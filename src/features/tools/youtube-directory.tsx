"use client";

import { useMemo, useState } from "react";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faArrowUpRightFromSquare, faMagnifyingGlass, faPlayCircle } from "@fortawesome/free-solid-svg-icons";
import type { ChannelCategory, StreamName } from "@/features/tools/channels-data";
import { STREAMS, channelUrl } from "@/features/tools/channels-data";

const ALL = "الكل";

export function YouTubeDirectory({ categories }: { categories: ChannelCategory[] }) {
  const [activeCategory, setActiveCategory] = useState(ALL);
  const [stream, setStream] = useState<StreamName | null>(null);
  const [query, setQuery] = useState("");
  const normalizedQuery = query.trim().toLocaleLowerCase("ar");

  const streamCategories = useMemo(
    () => categories.filter((category) => !stream || !category.streams || category.streams.includes(stream)),
    [categories, stream],
  );

  const visibleCategories = useMemo(() => {
    return streamCategories
      .filter((category) => activeCategory === ALL || category.category === activeCategory)
      .map((category) => ({
        ...category,
        channels: category.channels.filter((channel) => !normalizedQuery || `${channel.name} ${category.category}`.toLocaleLowerCase("ar").includes(normalizedQuery)),
      }))
      .filter((category) => category.channels.length > 0);
  }, [activeCategory, streamCategories, normalizedQuery]);

  const visibleCount = visibleCategories.reduce((total, category) => total + category.channels.length, 0);

  const pickStream = (next: StreamName | null) => {
    setStream(next);
    // المادّة المختارة قد لا تخصّ الشعبة الجديدة
    if (next && activeCategory !== ALL) {
      const category = categories.find((c) => c.category === activeCategory);
      if (category?.streams && !category.streams.includes(next)) setActiveCategory(ALL);
    }
  };

  return (
    <section className="bz-youtube-directory" id="channel-directory" aria-label="دليل قنوات يوتيوب">
      <div className="bz-youtube-discovery">
        <div className="bz-youtube-search-wrap">
          <FontAwesomeIcon icon={faMagnifyingGlass} aria-hidden="true" />
          <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="ابحث باسم الأستاذ أو المادة" aria-label="ابحث في القنوات" />
          {query && <button type="button" onClick={() => setQuery("")} aria-label="مسح البحث">مسح</button>}
        </div>
        <div className="bz-youtube-results-note"><strong>{visibleCount}</strong> قناة ظاهرة <span>{stream ? `لشعبة ${stream}` : "من كلّ الشعب"}</span></div>
      </div>

      <div className="bz-youtube-tabs bz-youtube-streams" role="tablist" aria-label="تصفية حسب الشعبة">
        <button type="button" role="tab" aria-selected={stream === null} className={stream === null ? "is-active" : ""} onClick={() => pickStream(null)}>كل الشعب</button>
        {STREAMS.map((name) => <button key={name} type="button" role="tab" aria-selected={stream === name} className={stream === name ? "is-active" : ""} onClick={() => pickStream(name)}>{name}</button>)}
      </div>

      <div className="bz-youtube-tabs" role="tablist" aria-label="تصفية حسب المادة">
        <button type="button" role="tab" aria-selected={activeCategory === ALL} className={activeCategory === ALL ? "is-active" : ""} onClick={() => setActiveCategory(ALL)}>كل المواد</button>
        {streamCategories.map((category) => <button key={category.category} type="button" role="tab" aria-selected={activeCategory === category.category} className={activeCategory === category.category ? "is-active" : ""} onClick={() => setActiveCategory(category.category)}>{category.category}<small>{category.channels.length}</small></button>)}
      </div>

      {visibleCategories.length === 0 ? (
        <div className="bz-youtube-empty"><FontAwesomeIcon icon={faMagnifyingGlass} /><h2>لا توجد نتيجة بهذا البحث</h2><p>جرّب اسماً أقصر أو اختر «كل المواد» للعودة إلى الدليل الكامل.</p><button type="button" onClick={() => { setQuery(""); setActiveCategory(ALL); setStream(null); }}>عرض كل القنوات</button></div>
      ) : (
        <div className="bz-youtube-category-list">
          {visibleCategories.map((category) => (
            <section key={category.category} className="bz-youtube-category">
              <div className="bz-youtube-category-head"><div><span className="bz-youtube-category-kicker">{category.streams ? category.streams.join(" · ") : "كلّ الشعب"}</span><h2>{category.category}</h2></div><span className="bz-youtube-category-count">{category.channels.length} قناة</span></div>
              <div className="bz-youtube-card-grid">
                {category.channels.map((channel) => (
                  <a key={channel.name} href={channelUrl(channel)} target="_blank" rel="noreferrer nofollow" className="bz-youtube-card">
                    <span className="bz-youtube-card-icon" aria-hidden="true"><FontAwesomeIcon icon={channel.id ? faPlayCircle : faMagnifyingGlass} /></span>
                    <span className="bz-youtube-card-body"><span className="bz-youtube-card-subject">{category.category}</span><strong>{channel.name}</strong><small>{!channel.id ? "بحث بالاسم في يوتيوب" : channel.inactive ? "لا تنشر منذ مدّة — دروسها باقية" : "القناة مباشرة"}</small></span>
                    <span className="bz-youtube-card-action">{channel.id ? "افتح القناة" : "ابحث"} <FontAwesomeIcon icon={faArrowUpRightFromSquare} /></span>
                  </a>
                ))}
              </div>
            </section>
          ))}
        </div>
      )}
    </section>
  );
}
