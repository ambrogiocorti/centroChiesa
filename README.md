# Pane e Parola

Sito statico ([centro-chiesa.it](https://centro-chiesa.it)) che spiega la fede cattolica in modo semplice: Bibbia con commenti per i giovani, liturgia del giorno, colori e paramenti, struttura della Chiesa e catechismo.

## Pagine

| Pagina | Contenuto |
| --- | --- |
| `index.html` | Home: liturgia di oggi, ricerca, versetto del giorno, sezioni, contatti |
| `bibbia.html` | Indice dei 73 libri con ricerca e scelta del capitolo |
| `capitolo.html?libro=lc&cap=15` | Capitolo: sintesi, testo (quando presente), commento e domande |
| `ore.html?data=2026-12-08&ora=lodi-mattutine` | Liturgia delle Ore del giorno (Invitatorio, Ufficio delle letture, Lodi, Ora media, Vespri, Compieta) nel rito romano o ambrosiano |
| `giorno.html?data=2026-12-08` | Liturgia di un giorno nel rito romano o ambrosiano: letture, Vangelo, orazioni, santo, colore |
| `paramenti.html?figura=sacerdote&colore=violet` | Figura con i paramenti indosso (sacerdote, diacono, vescovo, benedizione eucaristica), cliccabili e del colore scelto |
| `introduzione.html?id=gv` | Introduzione alla Bibbia, ai Testamenti, ai gruppi e ai libri |
| `chiesa.html` | Mappa della Chiesa, gerarchia, storia, glossario |
| `dettaglio-chiesa.html?id=pope` | Schede di approfondimento |
| `catechismo.html`, `lezione-catechismo.html?lezione=1-1` | Percorsi per anno e lezioni |
| `preghiere.html` | Preghiere di ogni giorno, preghiere a Maria e guida al Rosario con i misteri del giorno |
| `cerca.html?q=pastore` | Ricerca in pagine, libri, commenti, schede, glossario, lezioni, preghiere, paramenti e nel testo biblico |
| `chi-siamo.html`, `fonti.html`, `privacy.html` | Chi siamo e contatti, fonti dei testi, informativa privacy |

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
  data/commenti/         commenti in italiano, un file per libro (indice.json: libri presenti)
  data/commenti-en/      commenti in inglese, un file per libro (indice.json: libri presenti)
  data/preghiere.json    preghiere e misteri del Rosario
  data/versetti.json     versetti del giorno (uno al giorno, a rotazione)
  data/ricerca*.json     indici di ricerca (creati da tools/crea_indice_ricerca.py) (chiave "libro-capitolo")
  data/catechismo.json   anni e lezioni
  data/chiesa.json       schede della sezione Chiesa
  data/bibbia/           testo dei capitoli (elencati in indice.json)
  data/liturgia/         liturgia di ogni giorno (YYYY-MM-DD.json, elencati in indice.json)
  img/paramenti/         foto dei paramenti (licenze libere, crediti in paramenti.html)
  img/                   logo, favicon, segnaposto
```

## Riti

Il sito segue il **rito romano** e il **rito ambrosiano**. Il rito si sceglie nelle pagine Oggi e Paramenti (o con `?rito=roman|ambrosian`), resta salvato nel browser e le pagine ascoltano l'evento `ritechange`.

- `liturgy.js` calcola tempo, colore e celebrazione per i due riti. Il calendario ambrosiano (Avvento di sei domeniche, Quaresima dalla domenica, Settimana Autentica, tempi dopo Pentecoste, dopo il Martirio del Precursore e dopo la Dedicazione) è stato confrontato con il calendario delle letture della diocesi di Milano.
- Letture: `assets/data/liturgia/` (romano) e `assets/data/liturgia/ambrosiano/`, ognuna con il proprio `indice.json`.
- Paramenti: `assets/data/paramenti.json` (colori, figure, schede); la figura è disegnata in `assets/js/paramenti.js`.
- Catechismo: ogni lezione può avere un campo `riti` con paragrafi per `roman` e `ambrosian`.

## Bibbia: menu e introduzioni

Il menu Bibbia (`bible-menu.js`) si apre al passaggio del mouse ed è a fisarmonica: Testamento → gruppo → libro → capitoli. Ogni livello ha un'introduzione in `assets/data/introduzioni.json`, mostrata da `introduzione.html?id=<bibbia|at|nt|gruppo|libro>`.

## Aggiungere contenuti

- **Commento a un capitolo**: aggiungi una voce in `assets/data/commenti/<libro>.json`, ad esempio in `mc.json` il capitolo `"4": { "tema", "sintesi", "commento": [...], "domande": [...] }`.
- **Testo biblico**: il testo CEI 2008 completo (1.328 capitoli, note escluse) è in `assets/data/bibbia/<libro>-<capitolo>.json`, pubblicato con l'autorizzazione della parrocchia. Si rigenera con `python3 tools/importa_cei.py [id libri]` (richiede `beautifulsoup4` e accesso a bibbiaedu.it; salta i capitoli già presenti). La dicitura di copyright è in `assets/data/bibbia/info.json`. I versetti assenti nei manoscritti più antichi (es. Mt 17,21) sono marcati `"omesso": true`.
- **Liturgia del giorno**: `python3 tools/importa_liturgia.py [AAAA-MM-GG] [giorni]` scarica da chiesacattolica.it letture, orazioni e santo del giorno (predefinito: oggi e i 40 giorni successivi). La GitHub Action `.github/workflows/liturgia.yml` lo esegue ogni notte e fa il commit dei nuovi file. Le letture sono quelle del rito romano.
- **Letture ambrosiane**: `python3 tools/importa_ambrosiano.py [AAAA-MM-GG] [giorni]` scarica da chiesadimilano.it (calendario «Letture rito ambrosiano») letture, salmo, epistola, Vangelo e, nei giorni con più Messe (vigilie, Natale), le altre Messe in `altre_messe`. Scrive in `assets/data/liturgia/ambrosiano/` e aggiorna `indice.json`. La stessa Action lo esegue ogni notte.
- **Liturgia delle Ore**: `python3 tools/importa_ore.py [AAAA-MM-GG] [giorni] [romano|ambrosiano] [--forza]` scarica le ore del giorno da chiesacattolica.it (romano) e da chiesadimilano.it (ambrosiano, calendario «Liturgia delle Ore»). Scrive `assets/data/ore/<rito>/AAAA-MM-GG.json` (`{data, titolo, fonte, copyright, url, ore: [{id, nome, html}]}`) con HTML ripulito (solo `p`, `br`, `strong`, `em`, `h4`, `span` e classi `ore-*`), aggiorna `indice.json`, salta i giorni già presenti e cancella quelli più vecchi di 14 giorni. La stessa Action lo esegue ogni notte.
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

## Ricerca e SEO

- `python3 tools/crea_indice_ricerca.py` rigenera gli indici di ricerca dopo aver cambiato i dati (la Action notturna lo fa da sola). Il testo biblico (`ricerca-bibbia.json`) è caricato solo quando qualcuno cerca.
- `python3 tools/seo.py` rigenera in ogni pagina il blocco `<!-- SEO -->` (canonical, Open Graph, dati strutturati schema.org) partendo da `<title>` e `<meta name="description">`, e riscrive `sitemap.xml` e `robots.txt`. Va rieseguito quando si aggiunge una pagina o si cambia un titolo.
