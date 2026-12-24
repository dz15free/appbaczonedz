import Link from "next/link";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faArrowUpRightFromSquare, faFilePdf } from "@fortawesome/free-solid-svg-icons";
import { PARTNER, partnerPath, type PartnerSummary } from "./partner-summaries";
import { pagesWord } from "./summaries";

/** «من إعداد Study with Zack» مع رابط قناته — يظهر حيثما ظهرت ملخّصاته */
export function PartnerCredit() {
  return <span className="bz-sum-by">من إعداد <b dir="ltr">{PARTNER.name}</b> <a href={PARTNER.telegram} target="_blank" rel="noopener">قناته على تيليغرام <FontAwesomeIcon icon={faArrowUpRightFromSquare} /></a></span>;
}

export function PartnerCards({ items }: { items: PartnerSummary[] }) {
  return <div className="bz-sum-units">
    {items.map((p) => <Link key={p.slug} href={partnerPath(p)} prefetch={false} className="bz-sum-unit is-partner">
      <span className="bz-sum-unit-no" dir="ltr">{PARTNER.name}</span>
      <h3>{p.title}</h3>
      <span className="bz-sum-unit-meta"><FontAwesomeIcon icon={faFilePdf} /> {pagesWord(p.pages)}</span>
    </Link>)}
  </div>;
}
