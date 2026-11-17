import Album from './Album'
import { wedding } from './config'
import { useWeddingMotion } from './useWeddingMotion'
import floral from './assets/floral.svg'
import { heroPhoto, detailPhoto, widePhoto } from './photos'

export default function Wedding() {
  const { names, date, venue } = wedding
  const pageRef = useWeddingMotion()

  return (
    <div className="wedding-site" ref={pageRef}>
      <a className="skip-link" href="#celebration">Skip to celebration details</a>
      <div className="reading-progress" aria-hidden="true" />
      <header className="site-header">
        <a className="monogram" href="#top" aria-label={`${names.join(' and ')} — back to top`}>
          {names[0][0]}<span>&amp;</span>{names[1][0]}
        </a>
        <nav className="header-nav" aria-label="Wedding navigation">
          <a href="#celebration">Details</a>
          <a href="#wedding-links">Registry</a>
          <a href="#album">Photos</a>
        </nav>
        <span className="header-date">{date.iso.slice(5).replace('-', '.')}.{date.year.slice(-2)}</span>
      </header>

      <main className="wedding-page">
        <section className="invitation hero" id="top" aria-labelledby="couple-names">
          <div className="hero-garden" aria-hidden="true">
            <div className="garden-orbit" />
            {heroPhoto && <div className="hero-photo-frame"><img className="hero-photo" src={heroPhoto.src} alt="" width={heroPhoto.width} height={heroPhoto.height} fetchPriority="high" /></div>}
            <img className="floral hero-floral" src={floral} alt="" fetchPriority="high" />
          </div>
          <div className="hero-inner section-shell">
            <div className="hero-copy">
              <h1 className="couple-names" id="couple-names" aria-label={names.join(' and ')}>
                <span className="hero-name-first">{names[0]}</span>
                <span className="hero-name-second"><span className="couple-and">&amp;</span>{names[1]}</span>
              </h1>
              <div className="invitation-message">
                <p className="invitation-lead">Together with our parents</p>
                <div className="parents-names">
                  <p>{wedding.parents[0]}</p>
                  <span className="family-divider" aria-hidden="true">&amp;</span>
                  <p>{wedding.parents[1]}</p>
                </div>
                <p className="invitation-close">we invite you to our wedding reception.</p>
              </div>
            </div>
            <div className="hero-bottom">
              <a className="text-link hero-link" href="#celebration">Reception details <span aria-hidden="true">↓</span></a>
              <a className="text-link hero-link" href={wedding.invitationRequestUrl} target="_blank" rel="noopener noreferrer">Request a physical invitation <span aria-hidden="true">↗</span><span className="visually-hidden">(opens in a new tab)</span></a>
            </div>
          </div>
        </section>

        <section className="celebration" id="celebration" aria-labelledby="celebration-heading">
          <div className="section-shell celebration-layout">
            <div className="section-intro">
              <p className="section-kicker" data-reveal><span>01</span> Reception</p>
              <h2 id="celebration-heading" data-reveal="1">The <em>details.</em></h2>
              {detailPhoto && (
                <div className="detail-print">
                  <figure className="photo-frame detail-photo" data-reveal="2"><img src={detailPhoto.src} alt={detailPhoto.caption} width={detailPhoto.width} height={detailPhoto.height} loading="lazy" decoding="async" /></figure>
                </div>
              )}
            </div>
            <dl className="celebration-details">
              <div className="detail-row" data-reveal="1">
                <dt>The date</dt>
                <dd><time dateTime={date.iso}>{date.month} {date.day}, {date.year}</time><span>{date.weekday}</span></dd>
              </div>
              <div className="detail-row" data-reveal="2">
                <dt>The place</dt>
                <dd><address>{venue.name}<span>{venue.street}<br />{venue.city}</span></address></dd>
              </div>
              <div className="detail-row" data-reveal="3">
                <dt>The reception</dt>
                <dd>{wedding.reception}</dd>
              </div>
            </dl>
          </div>
        </section>

        {widePhoto && (
          <figure className="landscape-photo">
            <div className="meadow-parallax"><img src={widePhoto.src} alt={widePhoto.caption} width={widePhoto.width} height={widePhoto.height} loading="lazy" decoding="async" /></div>
          </figure>
        )}

        <section className="gifts-section" id="wedding-links" aria-labelledby="gifts-heading">
          <img className="floral section-floral" src={floral} alt="" aria-hidden="true" loading="lazy" />
          <div className="section-shell">
            <p className="section-kicker" data-reveal><span>02</span> Registry</p>
            <div className="gifts-intro">
              <h2 id="gifts-heading" data-reveal="1">Registry <em>&amp; gifts.</em></h2>
            </div>
            <nav className="wedding-links" aria-label="Wedding links">
              <a className="gift-link" href={wedding.registryUrl} target="_blank" rel="noopener noreferrer" data-reveal="1">
                <span className="gift-link-copy"><span className="gift-link-title">Amazon registry</span></span>
                <span className="link-arrow" aria-hidden="true">↗</span>
                <span className="visually-hidden">(opens in a new tab)</span>
              </a>
              <a className="gift-link" href={wedding.venmoUrl} target="_blank" rel="noopener noreferrer" data-reveal="2">
                <span className="gift-link-copy"><span className="gift-link-title">Venmo</span><span className="gift-link-caption">{wedding.venmoHandle}</span></span>
                <span className="link-arrow" aria-hidden="true">↗</span>
                <span className="visually-hidden">(opens in a new tab)</span>
              </a>
            </nav>
          </div>
        </section>

        <Album />
      </main>

      <footer className="wedding-footer">
        <img className="floral footer-floral" src={floral} alt="" aria-hidden="true" loading="lazy" />
        <div className="section-shell footer-content">
          <p className="footer-signature" data-reveal><em>{names.join(' & ')}</em></p>
          <div className="footer-bottom">
            <span>{date.month} {date.day}, {date.year}</span>
            <a className="text-link" href="#top">Back to top <span aria-hidden="true">↑</span></a>
          </div>
        </div>
      </footer>
    </div>
  )
}
