# first-widget: what is confirmed, and what nobody has yet seen on a live account

Checked against docs.github.com and our repositories on 2026-12-25: every button the page quotes, the starter's file list, the `widget.json` fields, the pointer file's fields and the store's checks match; nothing was corrected.

Confirmed on 2026-12-23 against GitHub's own documentation (docs.github.com/en/repositories/working-with-files/managing-files/creating-new-files, .../editing-files, .../creating-and-managing-repositories/creating-a-repository-from-a-template, and .../pull-requests/collaborating-with-pull-requests/proposing-changes-to-your-work-with-pull-requests/creating-a-pull-request): "Add file" then "Create new file", "Commit changes...", "Commit changes" or "Propose changes", the automatic copy when you add a file to a repository you do not own, "Use this template", "Create a new repository", "Create repository from template", and "Create draft pull request" from the arrow beside the button.

To confirm on a live account:

1. The page of a new repository made from the starter lists `.gitignore`, `.nvmrc`, `LICENSE`, `README.md`, `build.mjs`, `icon.svg`, `package.json`, `widget.json` and the folders `dist`, `src`, `tests`, `words`.
2. The commit page's copy button for the full commit id, and the wording of the public/private choice.
3. After "Propose changes" in the store repository, that one "Create pull request" click is enough.
4. The store's comment (result, size, preview link), that a draft pull request still gets the preview link, and that the merged pull request shows "Merged".
5. What an author sees when the id is already taken (the store refuses an id whose pointer was published before and later removed).
6. `npm test` in the starter on a machine with Node 22, with the store's checker cloned beside it.
7. Arabic terms chosen by meaning: pull request «طلب دمج», commit «إيداع», pointer file «ملف المؤشر», Beta «تجريبية», Stable «مستقرة», tag «تبويب».
