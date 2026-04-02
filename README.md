# HabitFlow Task Tracker

![HabitFlow UI](./ui.jpeg)

HabitFlow is a modern, premium Smart Task & Habit Tracker web application. 

## Features
- **Modern UI**: Polished, vibrant user interface with dynamic animations.
- **Dark Mode**: Toggle between light and dark themes.
- **Local Storage**: Your tasks are saved directly in your browser's local storage.
- **Filtering & Search**: Easily find and organize your tasks based on their status.
- **Streak Tracking**: Build your habits daily and keep track of your streaks.

## Setup Instructions
Since this is a client-side frontend project, no special server setup is required:
1. Clone this repository.
2. Open `index.html` in your favorite web browser.

## Tech Stack
- HTML5
- CSS3 (Vanilla)
- JavaScript (Vanilla)
- Icons by [Lucide](https://lucide.dev/)

## Regarding Data Storing (`data.xlsx`)
Please note that web applications primarily running in the browser cannot natively write directly to local files like `data.xlsx` on your computer due to security restrictions.

Currently, user data in HabitFlow is persistently stored within your web browser using **localStorage**. If you want user data to sync with an Excel file, you would either need:
1. To implement an **Export/Import** feature using a tool like [SheetJS](https://sheetjs.com/).
2. To create a **Backend Server** (e.g., using Node.js) that could read and write server-hosted `.xlsx` files or proper databases.
