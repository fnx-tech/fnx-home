import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Language } from '../language/languages';
import { BAGHDAD, type Location } from './location';
import { PlacePicker, type PlacePickerLabels } from './PlacePicker';

afterEach(cleanup);

const LABELS: PlacePickerLabels = {
  label: 'Place',
  device: 'My location',
  search: 'Search',
  noMatch: 'None',
  denied: 'Location not allowed. Keeping the current place.',
};

function Harness({
  locate,
  language = 'en',
  onChange,
}: {
  locate: () => Promise<{ latitude: number; longitude: number }>;
  language?: Language;
  onChange: (l: Location) => void;
}) {
  const [location, setLocation] = useState<Location>(BAGHDAD);
  return (
    <PlacePicker
      location={location}
      onChange={(next) => {
        setLocation(next);
        onChange(next);
      }}
      locate={locate}
      language={language}
      labels={language === 'ar' ? { ...LABELS, label: 'المكان', device: 'موقعي' } : LABELS}
    />
  );
}

describe('the place picker', () => {
  it('shows the current city, in the page language', () => {
    render(<Harness locate={vi.fn()} onChange={vi.fn()} />);
    expect(screen.getByRole('combobox')).toHaveTextContent('Baghdad');
    cleanup();
    render(<Harness locate={vi.fn()} language="ar" onChange={vi.fn()} />);
    expect(screen.getByRole('combobox')).toHaveTextContent('بغداد');
  });

  it('chooses a city without asking the device', () => {
    const locate = vi.fn();
    const onChange = vi.fn();
    render(<Harness locate={locate} onChange={onChange} />);
    fireEvent.click(screen.getByRole('combobox'));
    fireEvent.click(screen.getByRole('option', { name: 'Basra' }));
    expect(onChange).toHaveBeenCalledWith(expect.objectContaining({ kind: 'city', cityId: 'basra' }));
    expect(locate).not.toHaveBeenCalled();
  });

  it('asks the device for "My location" and stores the position', async () => {
    const locate = vi.fn().mockResolvedValue({ latitude: 36.19, longitude: 44.01 });
    const onChange = vi.fn();
    render(<Harness locate={locate} onChange={onChange} />);
    fireEvent.click(screen.getByRole('combobox'));
    fireEvent.click(screen.getByRole('option', { name: 'My location' }));
    await waitFor(() => expect(onChange).toHaveBeenCalledWith({ kind: 'device', latitude: 36.19, longitude: 44.01 }));
    expect(screen.getByRole('combobox')).toHaveTextContent('My location');
  });

  it('says so and keeps the current place when the device refuses', async () => {
    const onChange = vi.fn();
    render(<Harness locate={vi.fn().mockRejectedValue(new Error('denied'))} onChange={onChange} />);
    fireEvent.click(screen.getByRole('combobox'));
    fireEvent.click(screen.getByRole('option', { name: 'My location' }));
    expect(await screen.findByText(LABELS.denied)).toBeInTheDocument();
    expect(onChange).not.toHaveBeenCalled();
    expect(screen.getByRole('combobox')).toHaveTextContent('Baghdad');
  });
});
