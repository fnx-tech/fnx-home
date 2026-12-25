import {
  Alert,
  AlertDescription,
  Button,
  CodeInput,
  Field,
  FieldLabel,
  formatFileSize,
  Input,
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemGroup,
  ItemTitle,
  Progress,
  Skeleton,
  Text,
  toast,
  useConfirmDialog,
} from '@fenix/ui';
import { Download, RotateCcw, Trash2 } from 'lucide-react';
import { useEffect, useId, useState } from 'react';
import {
  type BackupApi,
  type BackupFailure,
  backupApi,
  createBackupApi,
  liveSession,
  SESSION_KEY,
  SESSION_VERSION,
} from '../../platform/server/backup';
import type { SnapshotList } from '../../platform/server/types';
import type { DeviceStore } from '../../platform/store/DeviceStore';
import { exportSnapshot, snapshotFileName } from '../../platform/store/snapshot';
import { useStoredValue } from '../../platform/store/useStoredValue';
import { type BackupWordKey, backupWords } from './words';

export interface CloudBackupProps {
  /** BCP-47 tag for the section's words and the Fenix parts' own words. */
  locale?: string;
  /** Defaults to the app's store. */
  store?: DeviceStore;
  /** Defaults to the app's cloud backup calls; tests pass one over a fake server. */
  api?: BackupApi;
  /** The export switches of the section above: what a saved copy holds. */
  includeFiles: boolean;
  includePrivate: boolean;
  /** Shows what restoring a copy would change, asks, and restores (the section's own restore, given the file's text). */
  onRestore: (text: string) => Promise<void>;
  /** Saves a text as a file on the device. */
  onSave: (text: string, name: string) => void;
}

type Problem = 'email' | 'code' | 'network' | 'too-many' | 'signed-out' | 'too-big' | 'over-limit' | 'save';

/** A fresh code lives this long; a request answered with less time left found a code already sent. */
const FRESH_CODE_SECONDS = 590;

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function problemOf(failure: BackupFailure, status?: number): Problem {
  if (failure === 'signed-out' || failure === 'too-big' || failure === 'over-limit') return failure;
  if (failure === 'status' && status === 429) return 'too-many';
  return failure === 'status' && (status === 401 || status === 400) ? 'code' : 'network';
}

/** The cloud part of the backup section: sign in with an emailed code, then save, list, download, restore and delete copies. */
export function CloudBackup({ locale, store, api, includeFiles, includePrivate, onRestore, onSave }: CloudBackupProps) {
  const w = backupWords(locale);
  // one set of calls for the section's life, so the effect below does not run again on every draw
  const [calls] = useState(() => api ?? (store ? createBackupApi({ store }) : backupApi));
  const emailId = useId();
  const codeId = useId();
  const { dialog, confirm } = useConfirmDialog();
  // the stored session makes this section draw again when the visitor signs in or out
  const stored = useStoredValue<unknown>(SESSION_KEY, { version: SESSION_VERSION, store });
  const signedIn = liveSession(stored.value, Date.now()) !== undefined;
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [sent, setSent] = useState(false);
  // seconds the emailed code still lives, as the server answered the last request
  const [codeSeconds, setCodeSeconds] = useState(FRESH_CODE_SECONDS);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<Problem | undefined>();
  const [list, setList] = useState<SnapshotList | undefined>();
  const [loading, setLoading] = useState(false);

  async function refresh() {
    setLoading(true);
    const result = await calls.list();
    setLoading(false);
    if (result.ok) {
      setList(result.data);
      setProblem(undefined);
    } else {
      setProblem(problemOf(result.failure, result.status));
    }
  }

  // the list is read once a visitor is signed in
  useEffect(() => {
    if (!signedIn) return;
    let current = true;
    setLoading(true);
    calls.list().then((result) => {
      if (!current) return;
      setLoading(false);
      if (result.ok) setList(result.data);
      else setProblem(problemOf(result.failure, result.status));
    });
    return () => {
      current = false;
    };
  }, [signedIn, calls]);

  async function sendCode() {
    setProblem(undefined);
    if (!EMAIL.test(email.trim())) {
      setProblem('email');
      return;
    }
    setBusy(true);
    try {
      const result = await calls.requestCode(email.trim());
      if (result.ok) {
        setCodeSeconds(result.data.expiresInSeconds);
        setSent(true);
      } else setProblem(result.failure === 'status' && result.status === 400 ? 'email' : problemOf(result.failure, result.status));
    } catch {
      setProblem('network');
    } finally {
      setBusy(false);
    }
  }

  async function signIn(full: string) {
    setProblem(undefined);
    setBusy(true);
    try {
      const result = await calls.signIn(email.trim(), full);
      setCode('');
      if (result.ok) setSent(false);
      else setProblem(problemOf(result.failure, result.status));
    } catch {
      setCode('');
      setProblem('network');
    } finally {
      setBusy(false);
    }
  }

  async function save() {
    setProblem(undefined);
    setBusy(true);
    try {
      const made = await exportSnapshot({ includeFiles, includePrivate }, { store });
      const space = list && { usedBytes: list.usedBytes, quotaBytes: list.quotaBytes };
      const result = await calls.upload(made.snapshot, made.bytes, space);
      if (result.ok) {
        toast(w('cloud.saved'));
        await refresh();
      } else {
        setProblem(problemOf(result.failure, result.status));
      }
    } catch {
      setProblem('save');
    } finally {
      setBusy(false);
    }
  }

  /** Runs one copy's download or restore with the buttons held, so a second click cannot ask again. */
  async function withCopy(id: string, then: (text: string) => void | Promise<void>) {
    if (busy) return;
    setProblem(undefined);
    setBusy(true);
    try {
      const text = await fetchText(id);
      if (text !== undefined) await then(text);
    } catch {
      setProblem('network');
    } finally {
      setBusy(false);
    }
  }

  async function fetchText(id: string): Promise<string | undefined> {
    const result = await calls.download(id);
    if (!result.ok) {
      setProblem(problemOf(result.failure, result.status));
      return undefined;
    }
    return JSON.stringify(result.data.snapshot);
  }

  async function remove(id: string) {
    const ok = await confirm({
      title: w('cloud.delete.title'),
      body: <Text>{w('cloud.delete.body')}</Text>,
      type: 'warning',
      look: 'classic',
      locale,
      okText: w('cloud.delete'),
      cancelText: w('backup.cancel'),
    });
    if (!ok || busy) return;
    setProblem(undefined);
    setBusy(true);
    try {
      const result = await calls.remove(id);
      if (result.ok) {
        toast(w('cloud.deleted'));
        await refresh();
      } else {
        setProblem(problemOf(result.failure, result.status));
      }
    } catch {
      setProblem('network');
    } finally {
      setBusy(false);
    }
  }

  async function deleteAccount() {
    const ok = await confirm({
      title: w('cloud.account.title'),
      body: <Text>{w('cloud.account.body')}</Text>,
      type: 'warning',
      look: 'classic',
      locale,
      okText: w('cloud.account.delete'),
      cancelText: w('backup.cancel'),
    });
    if (!ok || busy) return;
    setProblem(undefined);
    setBusy(true);
    try {
      const result = await calls.deleteAccount();
      if (result.ok) {
        toast(w('cloud.deleted'));
        setList(undefined);
      } else {
        setProblem(problemOf(result.failure, result.status));
      }
    } catch {
      setProblem('network');
    } finally {
      setBusy(false);
    }
  }

  function codeSentText() {
    if (codeSeconds >= FRESH_CODE_SECONDS) return w('cloud.code-sent', { email: email.trim() });
    const minutes = Math.max(1, Math.ceil(codeSeconds / 60));
    const category = new Intl.PluralRules(locale?.startsWith('ar') ? 'ar' : 'en').select(minutes);
    const key = (
      category === 'one' || category === 'two' || category === 'few' ? `cloud.code-resent.${category}` : 'cloud.code-resent.other'
    ) as BackupWordKey;
    return w(key, { email: email.trim(), minutes: String(minutes) });
  }

  // western digits in both languages
  const date = new Intl.DateTimeFormat(`${locale ?? 'en'}-u-nu-latn`, { dateStyle: 'medium', timeStyle: 'short' });
  const alert = problem && (
    <Alert tone="error">
      <AlertDescription>{w(`cloud.error.${problem}` satisfies BackupWordKey)}</AlertDescription>
    </Alert>
  );

  return (
    <div className="flex flex-col gap-3">
      <Text weight="medium">{w('cloud.title')}</Text>
      <Text tone="muted">{w('cloud.intro')}</Text>
      {signedIn ? (
        <>
          {list && (
            <>
              <Progress
                value={list.quotaBytes > 0 ? Math.min(100, (list.usedBytes / list.quotaBytes) * 100) : 0}
                aria-label={w('cloud.title')}
              />
              <Text tone="muted" size="sm">
                {w('cloud.space', {
                  used: formatFileSize(list.usedBytes, locale),
                  quota: formatFileSize(list.quotaBytes, locale),
                })}
              </Text>
            </>
          )}
          <Button variant="outline" size="sm" className="self-start" disabled={busy} onClick={save}>
            {w('cloud.save')}
          </Button>
          {alert}
          <Text weight="medium">{w('cloud.snapshots')}</Text>
          {loading && !list && <Skeleton className="h-12 w-full" aria-label={w('cloud.loading')} />}
          {list && list.snapshots.length === 0 && <Text tone="muted">{w('cloud.empty')}</Text>}
          {list && list.snapshots.length > 0 && (
            <ItemGroup>
              {list.snapshots.map((item) => (
                <Item key={item.id} variant="outline" size="sm">
                  <ItemContent>
                    <ItemTitle>{w('cloud.snapshot', { date: date.format(Date.parse(item.createdAt)) })}</ItemTitle>
                    <ItemDescription>
                      <bdi className="tabular-nums">{formatFileSize(item.bytes, locale)}</bdi>
                    </ItemDescription>
                  </ItemContent>
                  <ItemActions>
                    <Button
                      variant="ghost"
                      size="sm"
                      shape="square"
                      icon={Download}
                      aria-label={w('cloud.download')}
                      tooltip={w('cloud.download')}
                      loading={busy}
                      disabled={busy}
                      onClick={() => withCopy(item.id, (text) => onSave(text, snapshotFileName(new Date(item.createdAt))))}
                    />
                    <Button
                      variant="ghost"
                      size="sm"
                      shape="square"
                      icon={RotateCcw}
                      aria-label={w('cloud.restore')}
                      tooltip={w('cloud.restore')}
                      loading={busy}
                      disabled={busy}
                      onClick={() => withCopy(item.id, onRestore)}
                    />
                    <Button
                      variant="ghost"
                      size="sm"
                      shape="square"
                      icon={Trash2}
                      aria-label={w('cloud.delete')}
                      tooltip={w('cloud.delete')}
                      loading={busy}
                      disabled={busy}
                      onClick={() => remove(item.id)}
                    />
                  </ItemActions>
                </Item>
              ))}
            </ItemGroup>
          )}
          <div className="flex flex-wrap gap-2">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                calls.signOut();
                setList(undefined);
                setProblem(undefined);
              }}
            >
              {w('cloud.sign-out')}
            </Button>
            <Button variant="ghost" size="sm" icon={Trash2} disabled={busy} onClick={deleteAccount}>
              {w('cloud.account.delete')}
            </Button>
          </div>
        </>
      ) : (
        <>
          <Field>
            <FieldLabel htmlFor={emailId}>{w('cloud.email')}</FieldLabel>
            <Input
              id={emailId}
              type="email"
              inputMode="email"
              autoComplete="email"
              dir="ltr"
              value={email}
              disabled={sent}
              onChange={(event) => setEmail(event.target.value)}
            />
          </Field>
          {sent ? (
            <>
              <Text tone="muted">{codeSentText()}</Text>
              <Field>
                <FieldLabel htmlFor={codeId}>{w('cloud.code')}</FieldLabel>
                <CodeInput
                  id={codeId}
                  length={6}
                  value={code}
                  onChange={setCode}
                  onComplete={signIn}
                  disabled={busy}
                  invalid={problem === 'code'}
                />
              </Field>
              <div className="flex flex-wrap gap-2">
                <Button size="sm" disabled={busy || code.length < 6} onClick={() => signIn(code)}>
                  {w('cloud.sign-in')}
                </Button>
                <Button variant="ghost" size="sm" onClick={() => setSent(false)}>
                  {w('backup.cancel')}
                </Button>
              </div>
            </>
          ) : (
            <Button variant="outline" size="sm" className="self-start" disabled={busy} onClick={sendCode}>
              {w('cloud.send-code')}
            </Button>
          )}
          {alert}
        </>
      )}
      {dialog}
    </div>
  );
}
