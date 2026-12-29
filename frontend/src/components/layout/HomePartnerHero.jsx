import { ArrowRight } from "lucide-react";
import { Link } from "react-router-dom";
import partnerArt from "../../assets/studypeer-partners.webp";

export default function HomePartnerHero() {
  return (
    <section className="home-partner-hero relative isolate grid overflow-hidden rounded-[18px] border border-emerald-500/25 bg-[#0c4c36] text-white sm:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)] lg:min-h-[264px]">
      <div className="relative z-10 flex min-w-0 flex-col items-start justify-center p-5 sm:px-7 sm:py-8 lg:px-8">
        <h2 className="max-w-xl text-[clamp(1.75rem,3vw,2.75rem)] leading-[1.1] font-extrabold tracking-tight">
          Find a study partner
        </h2>
        <p className="mt-3 max-w-lg text-sm leading-relaxed text-emerald-50 sm:text-base">
          Connect with students working on the same topics.
        </p>
        <Link to="/study-request" className="mt-5 inline-flex min-h-11 items-center gap-2 rounded-xl bg-white px-4 py-2.5 text-sm font-bold text-[#101516] transition-colors hover:bg-emerald-50 sm:mt-6 sm:px-5">
          Browse requests <ArrowRight size={18} aria-hidden="true" className="rtl:rotate-180" />
        </Link>
      </div>
      <img
        src={partnerArt}
        alt=""
        width={1280}
        height={655}
        fetchPriority="high"
        className="-mb-2 h-37 w-full self-end object-contain object-bottom sm:h-auto sm:max-h-[300px] sm:scale-105 sm:object-[right_bottom] rtl:sm:object-[left_bottom]"
      />
    </section>
  );
}
