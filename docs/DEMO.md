# Demo data

The demo uses its own database, `aqarivo_demo`, and its own photo folder,
`backend/storage/demo`. Your normal database and photos are not changed.
All people, prices, addresses and pictures are invented.

First complete the setup in the [README](../README.md).

## 1. Create the demo database

Run this in the project folder:

```bash
docker compose --env-file backend/.env exec database sh -c 'createdb -U $POSTGRES_USER aqarivo_demo'
```

## 2. Add the data and start the API

Stop the normal backend first, because both use port 5000.
Then open a **new** terminal in the `backend` folder.

PowerShell:

```powershell
$env:POSTGRES_DB = "aqarivo_demo"
$env:LOCAL_STORAGE_DIR = "storage/demo"
$env:JWT_EXPIRES_IN = "2h"
npx tsx scripts/setupDemo.ts
npm run dev
```

Git Bash, macOS or Linux:

```bash
export POSTGRES_DB=aqarivo_demo
export LOCAL_STORAGE_DIR=storage/demo
export JWT_EXPIRES_IN=2h
npx tsx scripts/setupDemo.ts
npm run dev
```

The last setting keeps you signed in for two hours. Normally a session ends after 15 minutes.

These settings work only in this terminal. Close it to return to the normal database.

Start the frontend as usual and open <http://localhost:5173>.

## Demo accounts

| Email | Shows |
|---|---|
| `agency@example.test` | 16 published listings, a paid plan, 3 featured listings |
| `owner@example.test` | One pending, one draft and one rejected listing on the free plan |
| `customer@example.test` | Saved properties, a saved search, a viewing request and a conversation |
| `reviewer@example.test` | The administrator |

The password for all of them is `aqarivo-demo-only`.

## Good things to show

- **Homepage:** featured and latest properties.
- **Search:** try `Beirut`, `شقة`, or the filters for price and rooms.
- **Map:** listings in ten countries.
- **"Bright apartment near the sea":** photos, 360° tour and price history.
- **Themes:** use the sun/moon button in the header.
- **Dashboard:** compare the agency with the private owner.

- **Live messages:** sign in as the customer and the agency in two different browsers.
- **Alerts:** submit the draft "House with a wide terrace" as the private owner and approve it as the administrator.

An approved listing returns to draft when its owner edits it. Submit it and approve it again to publish it.

## Start again

Stop the demo backend, run this in the project folder, and repeat steps 1 and 2:

```bash
docker compose --env-file backend/.env exec database sh -c 'dropdb -U $POSTGRES_USER aqarivo_demo'
```

This deletes only the demo database. You can also delete `backend/storage/demo`.
