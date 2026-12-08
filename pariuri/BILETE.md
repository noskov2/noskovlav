# Regulile biletelor zilnice

Acest fisier il citeste Claude Code (Pasul 2) impreuna cu `data/azi.json`.
Rezultatul se scrie in `data/bilete-AAAA-LL-ZZ.json` si trebuie sa respecte **exact** `schema/bilet.json`.

## Datele de intrare (`data/azi.json`)

- `meciuri[]`: fiecare meci are `id_eveniment`, `sport`, `meci`, `ora`, `liga`, `statistici` (statisticile cheie) si `piete[]`.
- Fiecare element din `piete[]` este o selectie candidata:
  - `id` – identificatorul selectiei. **Copiaza-l exact in campul `id_candidat`** (altfel aplicatia nu poate verifica rezultatul).
  - `cota`, `prob_proprie` (modelul), `prob_implicita` (din cota, fara marja casei), `value = prob_proprie * cota - 1`.
- Selectiile cu `cota: null` **nu pot** intra pe bilete.
- `statistici.calitate_date = "slaba"` inseamna date putine: evita aceste meciuri.
- Toate meciurile din fisier incep azi, dupa ora rularii.

## Pasul de cercetare (web)

Pentru selectiile candidate (cele care pot intra pe bilete), cauta stiri de ultima ora:
- fotbal: absente/accidentari/suspendari, rotatie (ex. meci de cupa europeana la 3 zile), motivatie (echipa deja calificata/retrogradata, derby), vreme extrema, schimbare de antrenor;
- tenis: accidentari, retrageri recente, oboseala (meci lung ieri), adaptarea la suprafata, motivatie (turneu mic, final de sezon).

Pe baza stirilor, calculeaza `prob_ajustata` (pornind de la `prob_proprie`; ajustari tipice de 1–8 puncte procentuale; peste 10 puncte doar cu motiv foarte clar) si `incredere` de la 1 la 5.
Recalculeaza `value = prob_ajustata * cota - 1`. Daca o stire face selectia riscanta (jucator cheie absent, rotatie probabila), scoate-o de pe bilet.
Pune link-urile folosite in `surse`.

## Biletul SIGUR

- Cota totala **intre 2.00 si 3.00**.
- **Maxim 3 selectii** (ideal 2–3), din **meciuri diferite**.
- Doar selectii cu **probabilitate mare** (`prob_ajustata` >= 0.60) si **value pozitiv sau aproape de zero** (value >= -0.03).
- Cote individuale recomandate: 1.15 – 2.30.
- Prioritate: probabilitatea biletului cat mai mare, apoi valoarea asteptata.

## Biletul RISC

- Cota totala **in jur de 100: intre 80 si 130**.
- Selectiile cu **cel mai bun value** (value > 0), probabilitate >= 0.12.
- **Fara doua selectii din acelasi meci.**
- Cote individuale recomandate: 1.30 – 8.00.
- Un value peste +50% este aproape sigur o eroare de date sau de model: nu folosi astfel de selectii.

## La ambele bilete

- `cota_totala` = produsul cotelor (2 zecimale).
- `prob_estimata` = produsul `prob_ajustata` ale selectiilor (selectiile sunt tratate ca independente).
- `valoare_asteptata` = `prob_estimata * cota_totala - 1`.
- `rezumat`: 1–3 propozitii in romana despre logica biletului.
- Pentru fiecare selectie, `analiza` in romana, scurta:
  - `de_ce`: 1–3 propozitii (model, forma, statistici, stiri);
  - `riscuri`: 1–2 propozitii.
- `sursa` = `"claude"`, `analiza_ai` = `true`, `data` = data de azi, `generat_la` = momentul curent ISO 8601.
- Daca nu exista combinatii care respecta regulile, relaxeaza minim (ex. SIGUR cu value >= -0.06) si explica in `observatii`.
- Ordinea in `bilete`: intai SIGUR, apoi RISC.

## Exemplu minim

```json
{
  "data": "2026-12-08",
  "generat_la": "2026-12-08T12:20:00+02:00",
  "sursa": "claude",
  "analiza_ai": true,
  "bilete": [
    {
      "tip": "SIGUR",
      "cota_totala": 2.31,
      "prob_estimata": 0.47,
      "valoare_asteptata": 0.0857,
      "rezumat": "Doua favorite clare acasa, fara absente importante.",
      "selectii": [
        {
          "id_candidat": "fb-af1234567-DC-1X",
          "meci": "Echipa A - Echipa B",
          "ora": "21:00",
          "liga": "Premier League",
          "sport": "fotbal",
          "piata": "Sansa dubla",
          "selectie": "1X",
          "cota": 1.40,
          "prob_proprie": 0.74,
          "prob_ajustata": 0.75,
          "value": 0.05,
          "incredere": 4,
          "analiza": { "de_ce": "...", "riscuri": "..." },
          "surse": ["https://..."]
        }
      ]
    }
  ]
}
```
