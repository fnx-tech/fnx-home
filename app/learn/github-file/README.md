# github-file: what is confirmed, and what a later change must check again

Confirmed against GitHub's documentation on 2026-12-23 (docs.github.com/en/repositories/working-with-files/managing-files/creating-new-files and .../editing-files): "Add file", "Create new file", "Commit changes...", "Commit changes", the pencil to edit a file.

Confirmed in a browser on 2026-12-25, with the list `exam-calendar-github-file/sample-exams.json` of `fnx-tech/fnx-home-widget-examples`:

1. A `.json` file at raw.githubusercontent.com is readable from any page and is kept for 5 minutes (`cache-control: max-age=300`).
2. The test page takes `widget.js` in the box named in the guide, and the widget lists the exams after "Save".
3. On fnx.tools: "Edit layout", "Add a widget", "Store", "Add from link", "Read the widget", "Add", then the widget's Settings and "Save" shows the next exam.

Not seen on a signed-in GitHub page: "Repository name", "Public", "Add a README file", "Create repository" and "Raw".
