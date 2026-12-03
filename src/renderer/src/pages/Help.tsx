const FAQ: [string, string][] = [
  ['Mitä Health Check tekee?', 'Health Check etsii roskatiedostot (selainten välimuistit, väliaikaiset tiedostot, roskakori), laskee käynnistysohjelmat ja raskaat taustasovellukset sekä tarkistaa levytilan. "Korjaa kaikki" poistaa löydetyt roskatiedostot.'],
  ['Poistaako puhdistus salasanoja tai selainhistoriaa?', 'Ei. ALCleaner poistaa selaimista vain välimuistit. Evästeet, historia, salasanat ja kirjanmerkit säilyvät.'],
  ['Miksi osa kohteista näyttää "Puhdistaminen ei onnistu"?', 'Tiedosto voi olla käytössä (esim. selain on auki) tai sen poistaminen vaatii järjestelmänvalvojan oikeudet. Sulje ohjelmat tai käynnistä ALCleaner järjestelmänvalvojana (Asetukset → Tietoja) ja yritä uudelleen.'],
  ['Mihin kaksoiskappaleet poistetaan?', 'Roskakoriin, josta ne voi tarvittaessa palauttaa. Tiedostoja verrataan sisällön (SHA-1-tiiviste) perusteella, ei pelkän nimen.'],
  ['Mitä "Laita lepotilaan" tarkoittaa?', 'Sovellus suljetaan siististi, jotta se ei kuluta muistia ja suoritinta taustalla. Levossa olevat -välilehdeltä sovelluksen voi herättää (käynnistää) uudelleen.'],
  ['Mitkä käynnistysohjelmat voi poistaa käytöstä?', 'Yleensä pelialustat (Steam, Epic, Discord), päivitysapurit ja harvoin käytetyt työkalut. Pidä käytössä tietoturvaohjelmat, äänen ja näytönohjaimen apuohjelmat sekä tarvitsemasi pilvisynkronointi (esim. OneDrive).'],
  ['Miten ohjelmistopäivitykset toimivat?', 'Päivitykset haetaan Windowsin omalla paketinhallinnalla (winget). Päivitä-painike asentaa uuden version hiljaisesti.'],
  ['Miten ajurit kannattaa päivittää?', 'Turvallisimmin Windows Updaten valinnaisista päivityksistä tai laitevalmistajan omalla sovelluksella (NVIDIA, AMD, Intel). ALCleaner näyttää vanhimmat ajurit, jotta tiedät mitä tarkistaa.']
]

export default function Help() {
  return (
    <div className="page">
      <h1 className="page-title">Ohje</h1>
      <p className="page-desc">Usein kysytyt kysymykset.</p>
      <div style={{ maxWidth: 820 }}>
        {FAQ.map(([q, a]) => (
          <details className="help-q" key={q}>
            <summary>{q}</summary>
            <p>{a}</p>
          </details>
        ))}
      </div>
    </div>
  )
}
