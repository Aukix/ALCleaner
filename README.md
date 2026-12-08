<p align="center">
  <img src="resources/icon.png" width="96" alt="ALCleaner logo" />
</p>

<h1 align="center">ALCleaner</h1>

<p align="center">Windows-tietokoneen puhdistus- ja optimointityökalu. Kaikki tehdään paikallisesti, eikä sovellus lähetä tietoja minnekään.</p>

<p align="center">
  <img src="docs/health-check.png" width="720" alt="Health Check" />
</p>

## Asennus

### Helpoin tapa: valmis asennusohjelma

1. Lataa **`ALCleaner-Setup-x.y.z.exe`** [uusimmasta julkaisusta](https://github.com/Aukix/ALCleaner/releases/latest).
2. Aja se. Asennus ei vaadi järjestelmänvalvojan oikeuksia ja luo pikakuvakkeen työpöydälle ja Käynnistä-valikkoon.

> **Windows SmartScreen:** asennusohjelmaa ei ole allekirjoitettu maksullisella koodinallekirjoitusvarmenteella, joten Windows voi näyttää ilmoituksen *"Windows suojasi tietokonettasi"*. Valitse **Lisätietoja → Suorita silti**.

**Poisto:** Asetukset → Sovellukset → ALCleaner → Poista.

### Vaihtoehto: rakenna lähdekoodista (`install.cmd`)

**Vaatimukset:** Windows 10 tai 11 ja internetyhteys asennuksen ajaksi. Node.js:ää ei tarvitse asentaa itse.

> Käytä vain yhtä asennustapaa kerrallaan, koska molemmat asentavat sovelluksen samaan kansioon.

1. Lataa koodi: **Code → Download ZIP** ja pura se, tai kloonaa repositorio:
   ```powershell
   git clone https://github.com/Aukix/ALCleaner.git
   ```
2. Kaksoisnapsauta kansiossa tiedostoa **`install.cmd`**.

Asennusskripti
- lataa tarvittaessa Node.js:n (uusin LTS-versio nodejs.org:sta, SHA-256-tarkistettuna) kansioon `.tools\node`. Sitä käytetään vain rakentamiseen, eikä sitä asenneta järjestelmään. Jos koneella on jo Node.js 20.19 tai uudempi, käytetään sitä.
- asentaa riippuvuudet ja rakentaa sovelluksen,
- asentaa sen kansioon `%LOCALAPPDATA%\Programs\ALCleaner` (järjestelmänvalvojan oikeuksia ei tarvita),
- luo pikakuvakkeen **työpöydälle** ja **Käynnistä-valikkoon**,
- lisää ALCleanerin Windowsin **Asetukset → Sovellukset** -listaan.

Kun ajat `install.cmd`:n uudelleen, sovellus päivittyy uusimpaan versioon.

**Poisto:** Asetukset → Sovellukset → ALCleaner → Poista, tai aja `uninstall.cmd`.

## Ominaisuudet

| Näkymä | Mitä tekee |
|---|---|
| **Health Check** | Etsii roskatiedostot, tarkistaa käynnistysohjelmat, taustasovellukset, levyt ja muistin, antaa kuntopisteet ja korjaa kaiken yhdellä painalluksella |
| **Mukautettu puhdistus** | Noin 30 kohdetta: selainten välimuistit, Temp, roskakori, virheraportit, Discord, VS Code, Steam, npm… Analysoi ensin ja puhdistaa sitten. Evästeet, historia ja salasanat säilyvät. |
| **Asennuksen poisto** | Listaa asennetut ohjelmat ja käynnistää ohjelman oman poiston |
| **Kaksoiskappalehaku** | Vertaa tiedostoja SHA-1-tiivisteellä, valitsee kaksoiskappaleet automaattisesti ja siirtää ne roskakoriin |
| **Pilviaseman puhdistus** | OneDrive, Google Drive, Dropbox ja iCloud: suurimmat tiedostot, kaksoiskappaleet ja OneDriven "Vapauta tilaa" (vain verkossa) |
| **Suorituskyvyn optimoija** | Laittaa raskaat taustasovellukset lepotilaan ja herättää ne myöhemmin, ohitettavien lista |
| **Käynnistyksen hallinta** | Ottaa käynnistysohjelmia käyttöön tai pois käytöstä samalla tavalla kuin Tehtävienhallinta |
| **Ohjelmistopäivittäjä** | Hakee ohjelmistopäivitykset ja asentaa ne Windows Package Managerilla (winget) |
| **Ajuripäivittäjä** | Listaa ajurit ikineen ja vie Windows Updaten valinnaisiin päivityksiin |
| **Asetukset** | Vaalea, tumma tai automaattinen teema, ajastettu puhdistus ja "Tyhjennä roskakori" -pikavalikko |

<p align="center">
  <img src="docs/custom-clean.png" width="420" alt="Mukautettu puhdistus" />
  <img src="docs/duplicates.png" width="420" alt="Kaksoiskappalehaku" />
</p>

Osa puhdistuskohteista (esim. `C:\Windows\Temp` ja Windows Update -välimuisti) vaatii järjestelmänvalvojan oikeudet. ALCleanerin voi käynnistää uudelleen järjestelmänvalvojana kohdasta **Asetukset → Tietoja**.

## Kehitys

Teknologiat: Electron, React, TypeScript ja electron-vite.

```powershell
npm install
npm run dev        # kehitystila (hot reload)
npm run typecheck  # TypeScript-tarkistus
npm run pack       # pakattu sovellus kansioon release/win-unpacked
npm run dist       # asennusohjelma release/ALCleaner-Setup-<versio>.exe
```

```
src/main/      Electronin pääprosessi: puhdistus, PowerShell-kyselyt, IPC
src/preload/   Turvallinen IPC-silta (window.api)
src/renderer/  React-käyttöliittymä (sivut, komponentit, tyylit)
src/shared/    Jaetut tyypit
install.cmd    Asennus työpöytäsovellukseksi
scripts/       get-node.ps1: kannettavan Node.js:n lataus asennusta varten
uninstall.cmd  Poisto
```

## Lisenssi

[MIT](LICENSE) © 2026 Aulis Lamminmäki
