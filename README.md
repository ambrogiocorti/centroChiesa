# Centro Chiesa

Sito statico ([centro-chiesa.it](https://centro-chiesa.it)) che spiega la fede cattolica in modo semplice: Bibbia con commenti per i giovani, liturgia del giorno, colori e paramenti, struttura della Chiesa e catechismo.

## Pagine

| Pagina | Contenuto |
| --- | --- |
| `index.html` | Home: liturgia di oggi, accesso alle sezioni, contatti |
| `bibbia.html` | Indice dei 73 libri con ricerca e scelta del capitolo |
| `capitolo.html?libro=lc&cap=15` | Capitolo: sintesi, testo (quando presente), commento e domande |
| `giorno.html?data=2026-12-08` | Liturgia di un giorno: letture, Vangelo, orazioni, santo, colore e confronto con il rito del 1962 e ambrosiano |
| `paramenti.html?colore=violet` | Significato dei colori liturgici e dei paramenti, con foto |
| `chiesa.html` | Mappa della Chiesa, gerarchia, storia, glossario |
| `dettaglio-chiesa.html?id=pope` | Schede di approfondimento |
| `catechismo.html`, `lezione-catechismo.html?lezione=1-1` | Percorsi per anno e lezioni |

## Struttura

```
assets/
  css/style.css          stile unico, tema chiaro/scuro
  js/main.js             menu e footer comuni, utilità (CC.*)
  js/lang.js             traduzioni EN (l'italiano è nell'HTML)
  js/theme.js            tema chiaro/scuro
  js/bible-menu.js       voce "Bibbia" con sottomenu
  js/liturgy.js          calcolo di tempo, colore e solennità
  js/*-loader.js         caricatori di capitoli, lezioni, schede
  data/libri.json        libri e numero di capitoli
  data/commenti.json     commenti per capitolo (chiave "libro-capitolo")
  data/catechismo.json   anni e lezioni
  data/chiesa.json       schede della sezione Chiesa
  data/bibbia/           testo dei capitoli (elencati in indice.json)
  data/liturgia/         liturgia di ogni giorno (YYYY-MM-DD.json, elencati in indice.json)
  img/paramenti/         foto dei paramenti (licenze libere, crediti in paramenti.html)
  img/                   logo, favicon, segnaposto
```

## Riti

Il sito si legge in tre riti: **romano**, **ambrosiano** e **bizantino** (Chiese cattoliche italo-albanesi). Il rito si sceglie dal menu in alto (o con `?rito=roman|ambrosian|byzantine`) e resta salvato nel browser; le pagine ascoltano l'evento `ritechange`.

- `liturgy.js` calcola tempo, colore e celebrazione per ogni rito (romano, 1962, ambrosiano, bizantino).
- Letture: `assets/data/liturgia/` (romano), `assets/data/liturgia/ambrosiano/` e `assets/data/liturgia/bizantino/`, ognuna con il proprio `indice.json`.
- Paramenti: elenco latino e bizantino in `paramenti.html`.
- Catechismo: ogni lezione può avere un campo `riti` con paragrafi per `roman`, `ambrosian`, `byzantine`.

## Aggiungere contenuti

- **Commento a un capitolo**: aggiungi una voce in `assets/data/commenti.json`, ad esempio `"mc-4": { "tema", "sintesi", "commento": [...], "domande": [...] }`.
- **Testo biblico**: il testo CEI 2008 completo (1.328 capitoli, note escluse) è in `assets/data/bibbia/<libro>-<capitolo>.json`, pubblicato con l'autorizzazione della parrocchia. Si rigenera con `python3 tools/importa_cei.py [id libri]` (richiede `beautifulsoup4` e accesso a bibbiaedu.it; salta i capitoli già presenti). La dicitura di copyright è in `assets/data/bibbia/info.json`. I versetti assenti nei manoscritti più antichi (es. Mt 17,21) sono marcati `"omesso": true`.
- **Liturgia del giorno**: `python3 tools/importa_liturgia.py [AAAA-MM-GG] [giorni]` scarica da chiesacattolica.it letture, orazioni e santo del giorno (predefinito: oggi e i 40 giorni successivi). La GitHub Action `.github/workflows/liturgia.yml` lo esegue ogni notte e fa il commit dei nuovi file. Le letture sono quelle del rito romano.
- **Lezione di catechismo**: aggiungi un oggetto nell'array `lezioni` dell'anno in `assets/data/catechismo.json`.
- **Scheda della Chiesa**: aggiungi una chiave in `assets/data/chiesa.json` e il link `dettaglio-chiesa.html?id=<chiave>` in `chiesa.html`.

## Pannello di amministrazione

Il sito si gestisce da **`/admin/`** (es. https://centro-chiesa.it/admin/), un pannello in stile WordPress: pagine (modifica visuale o HTML), media, percorsi e lezioni di catechismo, commenti ai capitoli, testo biblico, liturgia del giorno, schede della Chiesa, glossario e, per i casi particolari, modifica diretta dei file dati.

- **Accesso**: con un token GitHub *fine-grained* limitato a questo repository, permesso *Contents: Read and write* (istruzioni nella pagina di accesso). Il token resta nel browser.
- **Salvataggio**: ogni salvataggio è un commit su `main` tramite l'API di GitHub; GitHub Pages pubblica la modifica in circa un minuto. La cronologia dei commit è anche lo storico delle revisioni.
- **Liturgia**: i giorni corretti a mano hanno `"manuale": true` e l'importazione notturna non li sovrascrive.
- **Glossario**: le voci sono in `assets/data/glossario.json` (lette da `assets/js/glossario.js` nella pagina Chiesa).

## Sviluppo locale

Le pagine caricano i dati con `fetch`, quindi serve un piccolo server:

```
python3 -m http.server 8000
```

e poi apri http://localhost:8000.

## Licenza

Vedi [LICENSE.md](LICENSE.md).
