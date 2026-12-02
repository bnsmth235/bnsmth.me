import React, { useId, useState } from "react";

interface CardProps {
  frontImage: string;
  title: string;
  backText: string;
  backLink?: { href: string; label: string };
}

const Card: React.FC<CardProps> = ({ frontImage, title, backText, backLink }) => {
  const [isFlipped, setIsFlipped] = useState(false);
  const detailsId = useId();

  return (
    <li className={backLink ? "card card-linked" : "card"} data-flipped={isFlipped}>
      <div className="card-front" aria-hidden="true">
        <img src={frontImage} alt="" draggable={false} />
        <span className="card-title">{title}</span>
        <span className="card-flip-hint">Tap to flip</span>
      </div>
      <button
        type="button"
        className="card-toggle"
        aria-label={`${isFlipped ? "Hide" : "Show"} ${title.toLowerCase()} details`}
        aria-expanded={isFlipped}
        aria-controls={detailsId}
        onClick={() => setIsFlipped((flipped) => !flipped)}
      />
      <div className="card-back" id={detailsId}>
        <img src={frontImage} alt="" className="card-back-img" draggable={false} />
        <span className="card-back-title">{title}</span>
        <p>{backText}</p>
        {backLink && <a className="card-back-link" href={backLink.href}>{backLink.label}</a>}
        <span className="card-flip-hint" aria-hidden="true">Flip back</span>
      </div>
    </li>
  );
};

export default Card;
