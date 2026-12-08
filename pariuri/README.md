# Analiza pariuri – aplicatie locala (uz personal)

Aplicatie web care ruleaza pe PC-ul tau (Windows) si se deschide in browser (si pe telefon, pe acelasi Wi-Fi).
Analizeaza meciurile de **fotbal** si **tenis** ale zilei, calculeaza probabilitati proprii si **value**, apoi
genereaza zilnic doua bilete: **SIGUR** (cota 2–3) si **RISC** (cota ~100).

**Totul e gratuit:** fara Anthropic API. Analiza AI ruleaza prin **Claude Code pe abonamentul tau Claude**,
iar datele vin doar din planuri gratuite.

> Probabilitatile sunt estimari ale unui model, nu garantii. Pariaza responsabil.

---

## Cum functioneaza

| Pas | Ce face | Unde |
|---|---|---|
| **Pasul 1** (cod, fara AI) | aduce meciuri, cote, forma, H2H, absente; calculeaza probabilitati (Poisson / Elo) si value; scrie `data/azi.json` | `npm run collect` |
| **Pasul 2** (Claude Code) | citeste `data/azi.json` + `BILETE.md`, cauta stiri pe web, ajusteaza increderea, scrie `data/bilete-AAAA-LL-ZZ.json` | `scripts/daily.ps1` |
| **Import** | aplicatia importa automat (la fiecare minut) fisierele noi de bilete in SQLite | automat |
| **Rezerva** | daca pasul Claude esueaza, biletele se fac algoritmic din value, marcate „fara analiza AI” | automat |
| **Rezultate** | verificare in cod: CASTIGAT / PIERDUT / ANULAT (17:00, 23:30, 02:30 si la pornire) | `npm run results` |

### Modele
- **Fotbal:** goluri marcate/primite in ultimele 5–10 meciuri, separat acasa/deplasare, raportate la media ligii →
  goluri asteptate (λ) → **Poisson** (cu corectie Dixon-Coles). Ajustari: **H2H** (15%, minim 3 meciuri) si **absente**
  (−3% atac per jucator absent). Rezulta 1X2, sansa dubla (1X, X2, 12), GG/NG. **Cornere:** mediile de cornere
  obtinute/cedate ale celor doua echipe → distributie negativ binomiala → peste/sub pe liniile oferite de case.
- **Tenis:** **Elo** general + Elo pe suprafata (hard/zgura/iarba), cu prior din clasament pentru jucatorii cu putine
  meciuri, ajustat cu **forma** (ultimele 10 meciuri) si **H2H**. **Game-uri:** model Markov pe game-uri, calibrat pe
  probabilitatea de castig → distributia totalului de game-uri → peste/sub.
- **Cote:** mediana intre case → probabilitati implicite **fara marja** (metoda proportionala) → `value = prob_proprie × cota − 1`.

---

## Surse de date (doar planuri gratuite)

| API | Plan gratuit | Folosit pentru |
|---|---|---|
| **API-Football** (api-sports.io) | 100 requesturi/zi | meciuri, cote 1X2/DC/GG/cornere, absente, H2H, clasament, cornere pe meci, rezultate |
| **The Odds API** | 500 credite/luna | cote fotbal (1X2) si tenis (castigator, peste/sub game-uri) |
| **ESPN tenis** (JSON public) | fara cheie | program ATP/WTA, rezultate, clasament |
| **football-data.org** (optional) | 10 req/minut | istoric goluri ligi mari (economiseste requesturi API-Football) |

### De ce ESPN pentru tenis (comparatie)
1. **ESPN (ales):** fara cont si fara cheie, program zilnic + rezultate + clasament ATP/WTA. E neoficial, dar e singura sursa
   gratuita cu toate trei. Forma, H2H si Elo pe suprafata le calculam local din rezultatele salvate (la prima rulare se descarca
   ultimele 60 de zile).
2. **AcesAPI:** 500 de credite gratuite pe luna, ATP/WTA, dar datele se actualizeaza o data pe zi si creditele se termina repede.
3. **Jeff Sackmann `tennis_atp`/`tennis_wta` (CSV):** istoric foarte bun, dar fara program zilnic, iar repo-urile nu mai raspund
   stabil.

Fiecare furnizor e un modul separat in `src/server/providers/`. Daca vrei sa schimbi furnizorul, scrii un modul nou care intoarce
aceleasi tipuri (`providers/types.ts`).

### Economisirea limitelor
- Toate raspunsurile se salveaza in SQLite (`http_cache`): aceleasi date nu se cer de doua ori.
- Ligi prioritizate: Liga Campionilor, Europa League, Conference League, Premier League, La Liga, Serie A, Bundesliga,
  Ligue 1, Liga 1, apoi Eredivisie, Primeira Liga, cupe nationale etc. Poti schimba lista in `.env` (`FOOTBALL_LEAGUES`).
- API-Football: 12 requesturi raman mereu rezervate pentru verificarea rezultatelor.
- The Odds API: creditele lunare ramase se impart egal pe zilele ramase din luna.
- In bara de sus a aplicatiei vezi **cate requesturi mai ai azi** pe fiecare API.
- Daca un API nu raspunde sau limita e atinsa: se logheaza (in `logs/`) si analiza continua cu ce exista.

> **Atentie la planul gratuit API-Football:** unele endpoint-uri pot fi limitate la anumite sezoane sau la cateva zile in jurul
> datei curente. Erorile de tip „Free plans do not have access…” apar in avertismentele analizei, iar aplicatia merge mai departe
> (de exemplu cu istoricul de la football-data.org si cotele de la The Odds API).

---

## Instalare

### 1. Cerinte
- Windows 10/11
- **Node.js 22 LTS** (de pe https://nodejs.org; la instalare bifeaza si „Tools for Native Modules” daca ti se ofera)
- Git (optional)

### 2. Aplicatia
```powershell
cd C:\cale\catre\noskovlav\pariuri
npm install
copy .env.example .env
notepad .env          # completeaza cheile API (vezi mai jos)
npm run build         # construieste interfata
npm start             # porneste aplicatia
```
La pornire, in consola apar adresele:
```
Pe acest PC:        http://localhost:3000
Pe telefon (Wi-Fi): http://192.168.1.23:3000
```
Ca sa vezi rapid aplicatia **fara chei** (date inventate): `npm run collect -- --demo`, apoi `npm run fallback`.
Datele demo nu se decontează automat (poti folosi `npm run results -- --demo` ca sa vezi statisticile cu rezultate aleatoare).
Sterge apoi `data/pariuri.db`, `data/azi.json` si `data/bilete-*.json` inainte de folosirea reala.

### 3. Cheile API gratuite
| Cheie in `.env` | De unde |
|---|---|
| `API_FOOTBALL_KEY` | Cont pe **https://dashboard.api-football.com/register** → dupa confirmarea emailului, in dashboard la **Account → My Access** copiezi „API Key”. Planul Free e activ implicit, fara card. Foloseste cheia de pe dashboard-ul api-sports, nu RapidAPI. |
| `ODDS_API_KEY` | **https://the-odds-api.com** → „Get API Key” → planul **Starter (Free)** → primesti cheia pe email. |
| `FOOTBALL_DATA_KEY` (optional) | **https://www.football-data.org/client/register** → tokenul vine pe email. |
| tenis (ESPN) | nu trebuie cheie |

---

## Claude Code pe abonament (fara API)

1. Instaleaza Claude Code (PowerShell):
   ```powershell
   irm https://claude.ai/install.ps1 | iex
   ```
   (sau `npm install -g @anthropic-ai/claude-code`). Verifica: `claude --version`.
2. Logheaza-te cu **contul Claude** (Pro/Max), nu cu API:
   ```powershell
   cd C:\cale\catre\noskovlav\pariuri
   claude
   ```
   La prima pornire alege **„Claude account with subscription”** si confirma in browser. Accepta si increderea in folder
   („trust this folder”). In Claude Code, comanda `/status` trebuie sa arate metoda de autentificare **Claude account** (Pro/Max),
   nu „API key”. Iesi cu `/exit`.
3. **Verifica sa NU fie setata `ANTHROPIC_API_KEY`** (daca e setata, Claude Code o foloseste si platesti la API):
   ```powershell
   echo $env:ANTHROPIC_API_KEY                                             # trebuie sa nu afiseze nimic
   [Environment]::GetEnvironmentVariable('ANTHROPIC_API_KEY', 'User')      # nimic
   [Environment]::GetEnvironmentVariable('ANTHROPIC_API_KEY', 'Machine')   # nimic
   ```
   Daca apare o valoare, sterge-o:
   ```powershell
   [Environment]::SetEnvironmentVariable('ANTHROPIC_API_KEY', $null, 'User')
   ```
   (pentru `Machine` ai nevoie de PowerShell ca Administrator), apoi deschide o fereastra noua.
   Pentru siguranta, `scripts/daily.ps1` scoate oricum variabila inainte sa porneasca Claude.
   Aplicatia nu foloseste Anthropic SDK si nu citeste nicio cheie Anthropic.
4. Test manual al pasului 2:
   ```powershell
   npm run collect
   powershell -ExecutionPolicy Bypass -File scripts\daily.ps1
   ```
   Log-ul complet e in `logs\daily-AAAA-LL-ZZ.log`.

Pasul 2 consuma din limitele abonamentului tau Claude. Daca limita e atinsa, scriptul face automat biletele algoritmic.

---

## Programare automata (Task Scheduler)

Din folderul `pariuri`, in PowerShell (de preferat **ca Administrator**, ca sa se creeze si regula de firewall pentru telefon):
```powershell
powershell -ExecutionPolicy Bypass -File scripts\setup-task.ps1
```
Scriptul creeaza:
- **„Pariuri - Analiza zilnica”**: zilnic la **12:00** ruleaza `scripts\daily.ps1`, cu optiunea
  **„Run task as soon as possible after a scheduled start is missed”** activa. Daca PC-ul e oprit la 12:00, analiza ruleaza
  cand il pornesti si te loghezi. Ruleaza doar daca mai sunt meciuri in ziua respectiva.
- **„Pariuri - Server aplicatie”**: porneste aplicatia la logarea in Windows (log in `logs\server.log`).

Verificare: `taskschd.msc` → Task Scheduler Library. Stergere:
```powershell
Unregister-ScheduledTask -TaskName 'Pariuri - Analiza zilnica' -Confirm:$false
Unregister-ScheduledTask -TaskName 'Pariuri - Server aplicatie' -Confirm:$false
```
Task-urile ruleaza doar cand esti logat, pentru ca Claude Code foloseste login-ul tau.

---

## Scripturi npm

| Comanda | Ce face |
|---|---|
| `npm run dev` | dezvoltare: server (port 3000) + interfata cu reincarcare automata (http://localhost:5173, accesibila si in retea) |
| `npm start` | porneste aplicatia (dupa `npm run build`) |
| `npm run build` | construieste interfata |
| `npm run collect` | Pasul 1 (`-- --demo` pentru date demo) |
| `npm run results` | verifica rezultatele |
| `npm run fallback` | bilete algoritmice pentru azi (`-- --force` suprascrie) |
| `npm run validate -- data\bilete-AAAA-LL-ZZ.json` | verifica un fisier de bilete fata de schema |
| `npm run import` | importa manual fisierele de bilete |
| `npm test` | testele (modele, bilete, decontare, furnizori cu raspunsuri simulate, pipeline) |

## Paginile aplicatiei
1. **Azi:** cele 2 bilete, cota totala, probabilitatea estimata, valoarea asteptata si analiza fiecarei selectii
   (de ce, riscuri, incredere 1–5, surse). Butonul **„Ruleaza analiza acum”** (sus) ruleaza doar Pasul 1.
2. **Meciuri:** toate selectiile analizate, cu filtre pe sport, liga, piata, sortabile dupa value; click pe un rand → statistici.
3. **Istoric:** toate biletele, filtru pe data si status, plus „Verifica rezultatele”.
4. **Statistici:** rata de castig si ROI pe tip de bilet, piata, liga si sport, la o **miza fixa** setata de tine; profit cumulat;
   **calibrarea** probabilitatilor (probabilitate estimata vs. rata reala de castig, scor Brier).

## Structura
```
pariuri/
├─ BILETE.md                 regulile biletelor (citite de Claude)
├─ schema/bilet.json         schema JSON a fisierului de bilete
├─ scripts/                  daily.ps1, setup-task.ps1, start.ps1
├─ data/                     pariuri.db (SQLite), azi.json, bilete-*.json
├─ logs/                     loguri aplicatie si rulari zilnice
├─ src/server/
│  ├─ providers/             apiFootball, footballData, theOddsApi, tennis/espn, demo, http (cache + limite)
│  ├─ analysis/              poisson, football, tennis (Elo + game-uri), odds, collect*, history, elo
│  ├─ tickets/               builder (reguli), store (schema + import), fallback
│  ├─ scheduler/             cron (node-cron), settle (rezultate)
│  ├─ db/                    schema SQLite
│  ├─ jobs/                  comenzile npm (collect, results, fallback, validate, import)
│  └─ index.ts               serverul Express (0.0.0.0)
├─ src/web/                  interfata React (Vite)
└─ tests/                    teste Vitest
```

## Probleme frecvente
- **`npm install` esueaza la `better-sqlite3`:** foloseste Node 22 LTS (are binare precompilate). Altfel instaleaza
  „Visual Studio Build Tools” cu „Desktop development with C++”.
- **Nu merge de pe telefon:** PC-ul si telefonul trebuie sa fie pe acelasi Wi-Fi; reteaua Windows trebuie sa fie „Private”;
  permite Node.js in Windows Firewall (sau ruleaza `setup-task.ps1` ca Administrator).
- **Nu apar bilete:** uita-te in `logs\daily-*.log` si in avertismentele de pe pagina Azi. Poti apasa „Genereaza bilete
  algoritmic”.
- **Tenisul nu are meciuri:** in afara sezonului (decembrie) sunt putine turnee ATP/WTA.
