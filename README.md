# Honey Cakes · Invoice Maker

A small, fast invoice app for Honey Cakes (West KK Nagar, Chennai). Non-GST invoices.

**Stack:** React + Vite, Tailwind CSS v4, React Router, jsPDF. Data is saved in a free Neon Postgres database through one Vercel function (`api/db.js`), so it is the same on every device. The database password stays on the server.

## Run locally

The pages need the `/api/db` function, so run the app with the Vercel CLI, which serves both:

```powershell
npm install
vercel link        # once, pick the invoice-maker project
vercel env pull    # copies DATABASE_URL and APP_PASSCODE into .env.local
vercel dev
```

## Build

```powershell
npm run build
```

## Deploy to Vercel

Push the folder to GitHub and import it in Vercel. `vercel.json` already sets the build command, output folder and SPA rewrites (everything except `/api/*` goes to the app).

Two environment variables are needed:

| Variable | Where it comes from |
| --- | --- |
| `DATABASE_URL` | Set for you when you add Neon: Vercel project → **Storage** → **Create Database** → **Neon** → connect it to this project. |
| `APP_PASSCODE` | Pick a passcode and add it under **Settings → Environment Variables**. The app asks for it once on each device. Use something long; anyone with it can see and change your invoices. |

The tables are created automatically the first time the app talks to the database.

## Where things live

| Area | File |
| --- | --- |
| Data access in the browser | `src/lib/storage.js` |
| Database API (one Vercel function) | `api/db.js`, `api/_lib/` |
| App state and actions | `src/store/StoreContext.jsx` |
| Invoice math, status, numbering | `src/lib/invoice.js` |
| Validation rules | `src/lib/validation.js` |
| PDF layout | `src/lib/pdf.js` |
| WhatsApp sharing | `src/lib/share.js` |
| Design tokens (colours, fonts) | `src/index.css` |

## Notes

- Invoice numbers look like `HC-2026-0001` and are generated from the highest existing number, so they are never reused. The prefix is editable in Settings.
- Customer details are copied onto each invoice when it is saved, so old invoices keep the address they were issued with.
- PDFs use "Rs." for amounts because the PDF's built-in font cannot draw the ₹ symbol. The screen shows ₹.
- WhatsApp: on phones the native share sheet attaches the PDF. On desktop the PDF is downloaded and WhatsApp opens with the message ready; attach the PDF in the chat.
- Data lives in Neon and shows on every device that has the passcode. **Settings → Download backup** still saves your own JSON copy, and **Restore from backup** replaces everything in the database.
- The first time the new version opens in a browser that has data from the old version, that data is copied into the database once. Nothing is deleted: a record only replaces the database copy if the browser copy was edited more recently. The old browser copy is left in place.
- Each record is stored as JSON (`jsonb`) in tables `products`, `customers`, `invoices`, plus one row in `settings`.
- Storage stays inside Neon's free plan (1 GB per project). **Settings** shows how much space the saved data uses. New entries stop saving once data reaches 700 MB (`STORAGE_STOP_MB`, optional), which leaves room for indexes and Postgres's own files; deleting, editing settings and restoring a backup still work. A single entry over 256 KB is refused. A typical invoice is a few KB, so 700 MB is well over 100,000 invoices.
