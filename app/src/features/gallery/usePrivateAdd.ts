import { useRef, useState } from 'react';
import { removeFile } from '../../platform/store/fileArea';
import { addPrivateFromFile, addPrivateFromLink, type PrivateDeps, type PrivateFailure } from '../../platform/widgets/privateWidget';
import type { KeptPrivate } from './storeTab';

/** Why a private widget was not read: the keeper's reasons, or a file that is not the widget the screen was opened for. */
export type PrivateProblem = PrivateFailure | 'differentWidget';

export type PrivatePhase = { step: 'pick' } | { step: 'busy' } | { step: 'review'; kept: KeptPrivate };

export interface PrivateAddOptions {
  /** The file area and the network the keeper uses; the browser's own when left out. */
  deps?: PrivateDeps;
  /** When set, a file of any other widget id is refused (the missing-file screen of one card). */
  expectedId?: string;
  /** The visitor accepted the review: the caller puts the widget on the page. */
  onConfirm: (kept: KeptPrivate) => void;
}

export interface PrivateAdd {
  phase: PrivatePhase;
  problem: PrivateProblem | undefined;
  readLink: (address: string) => Promise<void>;
  readFile: (file: File | undefined) => Promise<void>;
  confirm: () => void;
  /** Back to the start; a read in progress is cancelled and any file kept and not added is deleted. */
  discard: () => Promise<void>;
}

/** The two private-add screens share this: read and keep a file, show its review, then add it or throw it away. */
export function usePrivateAdd({ deps, expectedId, onConfirm }: PrivateAddOptions): PrivateAdd {
  const keeperBase: PrivateDeps = { ...deps, put: deps?.put ?? deps?.files?.put };
  const remove = deps?.files?.remove ?? removeFile;
  const [phase, setPhase] = useState<PrivatePhase>({ step: 'pick' });
  const [problem, setProblem] = useState<PrivateProblem | undefined>();
  // The read in progress; a discard replaces it, so a read that finishes late is thrown away with what it kept.
  const running = useRef<AbortController | undefined>(undefined);

  async function settle(read: (keeper: PrivateDeps) => ReturnType<typeof addPrivateFromFile>) {
    running.current?.abort();
    const mine = new AbortController();
    running.current = mine;
    setProblem(undefined);
    setPhase({ step: 'busy' });
    try {
      const result = await read({ ...keeperBase, signal: mine.signal });
      if (mine.signal.aborted) {
        // a file that could not be deleted is only unused space
        if (result.ok) await remove(result.fileId).catch(() => undefined);
        return;
      }
      if (!result.ok) {
        setProblem(result.reason);
        setPhase({ step: 'pick' });
      } else if (expectedId !== undefined && result.info.id !== expectedId) {
        // a file that could not be deleted is only unused space
        await remove(result.fileId).catch(() => undefined);
        setProblem('differentWidget');
        setPhase({ step: 'pick' });
      } else {
        setPhase({ step: 'review', kept: result });
      }
    } catch {
      if (mine.signal.aborted) return;
      setProblem('download');
      setPhase({ step: 'pick' });
    }
  }

  return {
    phase,
    problem,
    readLink: (address) => settle((keeper) => addPrivateFromLink(address, keeper)),
    readFile: async (file) => {
      if (file) await settle((keeper) => addPrivateFromFile(file, keeper));
    },
    confirm: () => {
      if (phase.step !== 'review') return;
      onConfirm(phase.kept);
      setPhase({ step: 'pick' });
    },
    discard: async () => {
      running.current?.abort();
      running.current = undefined;
      // a file that could not be deleted is only unused space
      if (phase.step === 'review') await remove(phase.kept.fileId).catch(() => undefined);
      setProblem(undefined);
      setPhase({ step: 'pick' });
    },
  };
}
