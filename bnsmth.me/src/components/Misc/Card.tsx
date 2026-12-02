import React, { useRef } from "react";

interface CardProps {
  frontImage: string;
  title: string;
  backText: string;
  backLink?: { href: string; label: string };
}

const Card: React.FC<CardProps> = ({ frontImage, title, backText, backLink }) => {
  const linkRef = useRef<HTMLAnchorElement>(null);
  const front = (
    <>
      <img src={frontImage} alt="" />
      <span className="card-title">{title}</span>
    </>
  );

  return (
    <div className={backLink ? "card card-linked" : "card"}>
      {backLink ? (
        <button type="button" className="card-front" aria-label={`Show ${title.toLowerCase()} details`}
          onClick={() => linkRef.current?.focus({ preventScroll: true })}>
          {front}
        </button>
      ) : <div className="card-front">{front}</div>}
      <div className="card-back">
        <img src={frontImage} alt="" className="card-back-img" />
        <span className="card-back-title">{title}</span>
        <p>{backText}</p>
        {backLink && <a ref={linkRef} className="card-back-link" href={backLink.href}>{backLink.label}</a>}
      </div>
    </div>
  );
};

export default Card;
