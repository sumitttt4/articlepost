# Habit Tracker Hub

A monthly habit tracker website, built with React, Tailwind CSS and [Glaze UI](https://glazeui.xyz) components. It follows the layout of the Habit Tracker Google Sheet:

- **Month summary:** completed against goal, plus a progress ring for each week.
- **Daily habit count** chart and **habit count by category** chart.
- **Daily habits:** a Month grid (weeks in colour, goal and progress per habit, daily completed / not completed / %) and a Day view for phones.
- **Weekly habits:** a short list for each week of the month.
- **Top 10 habits**, ranked by progress.
- **Habit coach** (Glaze `chat-window`): ask "What's left today?", say "I did my water", "Add habit stretch", and more.
- **Sync from Google Sheets:** paste the link to a Habit Tracker sheet (shared as "Anyone with the link") to load its habits, goals and ticks. It can keep syncing while the page is open.
- **Save back to Google Sheets:** add the script in `apps-script/Code.gs` to your sheet (Extensions → Apps Script), deploy it as a web app (Execute as: Me, Who has access: Anyone) and paste its URL into the site. Ticks for the sheet's month are then written into the sheet, and new habits go into its first empty row. The site shows these steps and has a Copy script button.
- Everything saves automatically in the browser. Export and import a backup to move between devices.

## Run locally

```sh
npm install
npm run dev
```

## Publish

`npm run build` writes a static site to `dist/`. The included workflow (`.github/workflows/deploy.yml`) deploys it to GitHub Pages: in the repository, go to **Settings → Pages** and set **Source** to **GitHub Actions**.

## Glaze components

Installed with the shadcn CLI, for example:

```sh
npx shadcn@latest add sumitttt4/glazeui/glaze#main
npx shadcn@latest add sumitttt4/glazeui/chat-window#main
```
