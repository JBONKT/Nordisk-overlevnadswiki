# Nordisk Överlevnadswiki

Svensk offline-portal (v7) och uppslagsbok om överlevnad, självförsörjning och samhällsbyggnad i nordiskt klimat. Portalen ligger i `index.html`. Wikin ligger i `wiki/` och består av en startsida, **23 kapitel** och separata verktyg. Innehållet vilar på **141 källor**.

## Öppna portalen

Öppna `index.html` i webbläsaren för att läsa portalen och wikin direkt från disk.

För automatisk offlinelagring krävs HTTPS eller localhost. Starta en lokal server:

```sh
python3 -m http.server 8000 --bind 127.0.0.1
```

Öppna sedan <http://127.0.0.1:8000/>.

## Innehåll

| Katalog eller fil | Innehåll |
| --- | --- |
| `index.html` | Överlevnadsportalen v7 |
| `wiki/index.html` | Överlevnadswikins startsida |
| `wiki/01-*.html` – `wiki/23-kallor.html` | 23 kapitel, inklusive källförteckningen |
| `wiki/assets/` | Stil, sökindex, källregister och verktygsskript |
| `offline.html` | Reservsida när en osparad sida öppnas utan nätverk |

## Säkerhet och offlineanvändning

- `.htaccess` skickar en Content-Security-Policy-header på Apache. Samma policy, utom `frame-ancestors`, finns som metatagg på varje sida. Skript tillåts endast från den egna webbplatsen, och befintliga inline-skript tillåts genom SHA-256-hashar.
- `sw.js` sparar portalen, wikin och verktygen vid första besöket. Sidor hämtas från nätverket när det finns anslutning och från cachen när enheten är offline. Om sidan inte finns sparad visas `offline.html`.
- Service workern är begränsad till katalogen där den ligger. När webbplatsen publiceras under `/overlevnad/` gäller den bara `/overlevnad/` och dess underkataloger, inte `/verktyg/` eller `/docs/`.
- Cachen tillhör endast överlevnadsportalen. Egna checklistor och andra inställningar sparas fortfarande lokalt i webbläsaren.

## Publicering

Publicera webbfilerna i repositoryts rot under `/overlevnad/`, inklusive den dolda filen `.htaccess`. Publicera inte `README.md`, `.gitignore` eller `scripts/`. Ladda upp `sw.js` sist.

## Kontroll och uppdatering

```sh
python3 scripts/build-offline.py        # uppdatera CSP-hashar och offlinecache efter ändringar
python3 scripts/build-offline.py --check
python3 scripts/verify.py
```

Handboken innehåller inga instruktioner för tillverkning av vapen, ammunition eller sprängämnen.
