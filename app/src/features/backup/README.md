# backup

Export and import of every setting as one file, and a cloud copy of it. It is a section of the settings Sheet.

- `BackupSettings.tsx`: switches for files and for private items (both off), the size the file would have (a warning over 25 MB), "Save to a file" (`fnx-settings-<date>.json`), and "Restore from a file" (`FileInput`): the file is read, a confirmation dialog shows how many values are new, changed or the same, the cards the restore adds (`platform/store/addedCards.ts`), and the remembered folders to pick again; on confirm the snapshot is restored and the page reloads. A bad file shows its reason and changes nothing.
- Cards the restore adds that carry a program file from the file's maker (a private widget) come first, in a warning, each with the addresses its widget file declares ("Contacts these addresses", or "Contacts no outside address"), in the words of the add-a-private-widget window. The addresses are read from the widget file itself (`withAddresses`), never from the options the settings file gives; a card whose file cannot be read lists none.
- A restore puts back only keys the app owns. A store widget's file address and fingerprint are kept only when they are the store's own, and its file id is cleared. A private widget's `info` (which gives its frame the addresses it may contact) is rebuilt from its restored file, and a private card whose file cannot be read loses its file id and `info` (`platform/store/snapshot.ts`).
- It builds on `platform/store/snapshot.ts`; the words are in `words/en.json` and `ar.json`.
- `SettingsSheet` draws the section last, when `labels.backup` and `backup` are given; HomePage passes them.

## Cloud backup

`CloudBackup.tsx` is the last part of `BackupSettings`, under a `Separator`, drawn when the server answers (`serverAnswers()`). It uses the same two switches (files, private items) for what a saved copy holds, and runs on `platform/server/backup.ts` (`contracts/server.md`, `/backup/*`). The built site talks to `https://fnx.tools/api`; in development and tests `SERVER_BASE` is empty and it all answers from the fixtures.

- Signed out: an email `Input`, "Send me a code", then the 6-digit `CodeInput` (Fenix's code field; the plan table says `InputOTP`, whose own comment sends real code fields to `CodeInput`). Sign-in runs when the sixth digit is typed. A wrong code, a bad email and a server that cannot be reached each have their own message.
- Signed in: a `Progress` bar and "Space used x of y", "Save a copy to the cloud", the list (`ItemGroup`, one `Item` per copy: date and size, with download, restore and delete), "Sign out" and "Delete my account".
- A copy over 25 MB, or over the room left, is refused before any request; a `413` from the server reads the same. Deleting a copy or the account asks first (`ConfirmationDialog`).
- Download saves the stored file to the device; restore hands its text to the section's own restore (the same preview, confirmation and reload as a file picked from the device).
- The session (`backup.token`: token and end time) stays on the device. `NEVER_EXPORTED_KEYS` keeps it out of every export, and a file that carries it is read without it. A `401` from the server forgets it.

A copy is saved with the section's two switches as they are; the cloud copy limit is the same 25 MB as a file (`BACKUP_LIMIT`), checked against the room left when the list is known; the sign-in lasts as long as the server says (`expiresAt`), and there is no "remember me" choice.
