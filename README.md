# Boardgame Night Planner

Scaffold React + Vite + TypeScript con routing, React Query, Tailwind CSS, React Hook Form, Zod, date-fns e Supabase.

## Requisiti
- Node.js 18+ (consigliato 20+)

## Install
```bash
npm install
```

## Run (dev)
```bash
npm run dev
```

## Build
```bash
npm run build
```

## Test
```bash
npm run test
```

## Deploy su GitHub Pages (scelto: HashRouter)
Per evitare errori di routing su GitHub Pages, l'app usa `HashRouter`.

### Passi
1. Crea un repo su GitHub chiamato **boardgame-night-planner**.
2. Nel repo GitHub, vai in **Settings → Secrets and variables → Actions** e crea:
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_ANON_KEY`
3. Pusha il codice sul branch `main`.
4. Vai in **Settings → Pages** e imposta **Source: GitHub Actions**.
5. Attendi la fine del workflow “Deploy to GitHub Pages”.

L'app sarà disponibile su:
`https://TUO_USER.github.io/boardgame-night-planner/`

## Variabili d'ambiente
Copia `.env.example` in `.env` e inserisci le credenziali Supabase.

## Admin seed (SQL)
Esegui questa query su Supabase per creare l'utente admin iniziale (adatta la password):
```sql
insert into app_users (username, password_hash, is_admin, is_active)
values ('rs_admin', 'SOSTITUISCI_HASH_SHA256', true, true);
```

## Migrazione DB finale
Apri il SQL Editor del progetto Supabase, incolla ed esegui il contenuto di:
`/Users/riccardosighinolfi/Documents/CODEX/BOARDGAME-NIGHT/boardgame-night-planner/supabase/migrations/999_final_align.sql`

La migrazione e idempotente: puo essere eseguita piu volte senza perdere dati.
