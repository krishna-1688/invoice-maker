# Honey Cakes · Invoice Maker

A small, fast invoice app for Honey Cakes (West KK Nagar, Chennai). Non-GST invoices.

**Stack:** React + Vite, Tailwind CSS v4, React Router, jsPDF. Data is stored in the browser (localStorage) behind an async storage layer, ready for Supabase later.

## Run locally

```powershell
npm install
npm run dev
```

## Build

```powershell
npm run build
```

## Deploy to Vercel

Push the folder to GitHub and import it in Vercel. `vercel.json` already sets the build command, output folder and SPA rewrites. No environment variables are needed.

## Where things live

| Area | File |
| --- | --- |
| Data access (swap for Supabase here) | `src/lib/storage.js` |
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
- Data lives in one browser. Use **Settings → Download backup** regularly.
