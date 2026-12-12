SECRETARY
=========
A free office suite that runs on your own computer. Nothing to install, no account, nothing uploaded.

START
  Double-click  Secretary.bat
  It opens in a window of its own (Edge or Chrome). Close the window when you're done; it stops by itself.
  If Windows SmartScreen says it doesn't know the app: More info -> Run anyway (it's a plain batch file starting
  the Python that comes in this folder).

WHAT'S IN IT
  Brief     a daily brief that writes itself from your projects board (photos, due dates, questions)
  PDF       open, merge, reorder, rotate, mark up, sign, stamp, fill forms, shrink to email size, split
  Docs      write with styles, fonts, lists, tables, pictures; open and save Word (.docx), PDF
  Slides    open PowerPoint files; the Style dial restyles the whole deck; present full screen or with a presenter
            view (notes, next slide, timer; the audience window goes on the projector); save PowerPoint (.pptx), PDF
  Sheets    formulas explained in plain words, errors that say what went wrong, charts; open and save Excel
  Base      make a database from templates; grid, cards, board and form views; draw links between tables
  Money     drop a bank statement (PDF, CSV, OFX, or a photo) -> where your money went, in a live spreadsheet;
            receipts and bills read from photos, matched to the bank, bills to pay in the Brief
  Shifts    fair staff schedules: life cards (availability, second jobs, special needs), time off, holidays,
            seniority for money shifts, call-out cover list, every pick explained; hours go to Payroll
  Payroll   hours in -> federal + Hawaii withholding, checks and pay stubs, 941 / W-2 totals (2026 rules)
  Tax       your 2026 federal return, estimated live with every line explained (2026 IRS numbers)
  Make an App  build your company its own app (clients, jobs, quotes, invoices, inspections, RFIs...):
            saves one .html file that works offline on any phone or computer
  SiteBook  field photos filed by building > project > area > unit > date, full size; mark-ups, Outlook emails
            filed to unit and topic, site visit reports, spall & pay-app checks, close-out packets
  Sell & Find  sell things with photos -> fair price -> listings -> safe buyers; find things you want

AI (OPTIONAL)
  Sell It reads photos and guesses prices with an AI; Find It can ask for a second opinion.
  Secretary uses whichever is on this PC:
   - Claude Code (installed and signed in), or
   - LM Studio with a vision model loaded (Gemma 3, Qwen VL), at http://127.0.0.1:1234
  Everything else works without any AI.

YOUR WORK
  Kept inside the browser profile that Secretary's window uses, on this PC. Use each tab's Save / Backup buttons
  to keep copies as files. Payroll and Tax are helpers, not tax advice: check your first results.

SETTINGS
  app/settings.json: the port (8783), the LM Studio address, and whether it opens a window.

LICENCE
  Secretary is MIT licensed. Third-party libraries and their licences are listed in licenses/.
