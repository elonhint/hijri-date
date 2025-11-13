import React, { useEffect, useState, useRef } from "react";
import tzlookup from "tz-lookup";

export default function MinimalResponsiveWorldTimeHijri() {
  const [coords, setCoords] = useState(null);
  const [place, setPlace] = useState(null);
  const [countryName, setCountryName] = useState("");
  const [countryCode, setCountryCode] = useState("");
  const [timeZone, setTimeZone] = useState(null);
  const [nowTick, setNowTick] = useState(Date.now());
  const [searchQuery, setSearchQuery] = useState("");
  const [error, setError] = useState(null);
  const [hijriApi, setHijriApi] = useState(null);
  const [hijriOffsetDays, setHijriOffsetDays] = useState(0);
  const [events, setEvents] = useState([]);
  const [modalOpen, setModalOpen] = useState(false);
  const [modalContent, setModalContent] = useState("");
  const [loading, setLoading] = useState(true);
  const timer = useRef(null);

  const theme = {
    bg: "#0b1220",
    card: "#071028",
    skyBlue: "#9bd6ff",
    muted: "#94a3b8",
    accent: "#60a5fa",
    hover: "#3b82f6",
  };

  useEffect(() => {
    timer.current = setInterval(() => setNowTick(Date.now()), 1000);
    return () => clearInterval(timer.current);
  }, []);

  // hide loading when we have a place and timezone
  useEffect(() => {
    if (timeZone && place !== null) setLoading(false);
  }, [timeZone, place]);

  useEffect(() => {
    if (!navigator.geolocation) {
      setError("Geolocation not supported.");
      setLoading(false);
      return;
    }
    navigator.geolocation.getCurrentPosition(
      async (p) => {
        setLoading(true);
        await updateLocation(p.coords.latitude, p.coords.longitude, true);
        setLoading(false);
      },
      () => {
        setError("Location access denied. Use search bar to pick a city.");
        setLoading(false);
      }
    );
  }, []);

  async function reverseGeocode(lat, lon) {
    try {
      const url = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${lat}&lon=${lon}`;
      const res = await fetch(url, { headers: { "User-Agent": "MinimalWorldTimeHijri/1.0" } });
      const j = await res.json();
      const a = j.address || {};
      const city = a.city || a.town || a.village || a.county || a.state || j.display_name || "Unknown place";
      const country = a.country || "";
      const cc = (a.country_code || "").toUpperCase();
      return { city, country, countryCode: cc };
    } catch (e) {
      console.warn("Reverse geocode failed", e);
      return { city: searchQuery || "Unknown place", country: "", countryCode: "" };
    }
  }

  async function updateLocation(lat, lon, reverse = false) {
    setCoords({ lat, lon });
    setError(null);
    try {
      const tz = tzlookup(lat, lon);
      setTimeZone(tz);
    } catch {
      setError("Timezone lookup failed.");
      setTimeZone(Intl.DateTimeFormat().resolvedOptions().timeZone);
    }
    if (reverse) {
      const r = await reverseGeocode(lat, lon);
      setPlace(r.city);
      setCountryName(r.country || "");
      setCountryCode(r.countryCode || "");
    }
  }

  async function searchCity(q) {
    if (!q.trim()) return;
    setLoading(true);
    setError(null);
    try {
      const url = `https://nominatim.openstreetmap.org/search?format=jsonv2&q=${encodeURIComponent(q)}&addressdetails=1&limit=1`;
      const r = await fetch(url, { headers: { "User-Agent": "MinimalWorldTimeHijri/1.0" } });
      const j = await r.json();
      if (j.length > 0) {
        const city = j[0];
        const a = city.address || {};
        const cityName = a.city || a.town || a.village || a.county || a.state || city.display_name || q;
        const country = a.country || "";
        const cc = (a.country_code || "").toUpperCase();
        setPlace(cityName);
        setCountryName(country);
        setCountryCode(cc);
        await updateLocation(+city.lat, +city.lon, false);
        setLoading(false);
      } else {
        setError("City not found.");
        setLoading(false);
      }
    } catch (err) {
      console.error(err);
      setError("City search failed.");
      setLoading(false);
    }
  }

  function getFlagURL(code) {
    if (!code) return null;
    return `https://flagcdn.com/w40/${code.toLowerCase()}.png`;
  }

  function getPartsForInstant(instantMs, tz) {
    const dtf = new Intl.DateTimeFormat("en-US", {
      timeZone: tz,
      year: "numeric",
      month: "long",
      day: "numeric",
      hour: "numeric",
      minute: "numeric",
      second: "numeric",
      hour12: true,
    });
    const parts = dtf.formatToParts(new Date(instantMs));
    const obj = {};
    for (const p of parts) obj[p.type] = p.value;
    return {
      year: +obj.year,
      month: obj.month,
      day: +obj.day,
      hour: obj.hour,
      minute: obj.minute,
      second: obj.second,
      dayPeriod: obj.dayPeriod,
    };
  }

  useEffect(() => {
    let cancelled = false;
    async function fetchHijri(parts, offsetDays) {
      if (!parts) return;
      try {
        const monthNumber = new Date(`${parts.month} 1, ${parts.year}`).getMonth() + 1;
        const localDate = new Date(Date.UTC(parts.year, monthNumber - 1, parts.day));
        localDate.setUTCDate(localDate.getUTCDate() + (offsetDays || 0));
        const day = String(localDate.getUTCDate()).padStart(2, "0");
        const month = String(localDate.getUTCMonth() + 1).padStart(2, "0");
        const dateStr = `${day}-${month}-${localDate.getUTCFullYear()}`;
        const url = `https://api.aladhan.com/v1/gToH?date=${encodeURIComponent(dateStr)}`;
        const res = await fetch(url);
        const j = await res.json();
        if (!cancelled && j && j.data && j.data.hijri) {
          const h = j.data.hijri;
          const monthName = h.month && (h.month.en || h.month.ar) ? (h.month.en || h.month.ar) : h.month;
          setHijriApi(`${h.day} ${monthName} ${h.year} AH`);
          return;
        }
      } catch (e) {
        console.warn("Failed to fetch hijri from API", e);
      }
      if (!cancelled) setHijriApi(null);
    }

    const renderTZ = timeZone || Intl.DateTimeFormat().resolvedOptions().timeZone;
    const parts = renderTZ ? getPartsForInstant(nowTick, renderTZ) : null;
    fetchHijri(parts, hijriOffsetDays);
    return () => {
      cancelled = true;
    };
  }, [nowTick, timeZone, hijriOffsetDays]);

  useEffect(() => {
    let cancelled = false;
    async function fetchEvents(parts) {
      if (!parts) return setEvents([]);
      try {
        const monthNumber = new Date(`${parts.month} 1, ${parts.year}`).getMonth() + 1;
        const url = `https://en.wikipedia.org/api/rest_v1/feed/onthisday/events/${monthNumber}/${parts.day}`;
        const r = await fetch(url);
        if (!r.ok) throw new Error("events fetch failed");
        const j = await r.json();
        if (!cancelled && j && Array.isArray(j.events)) {
          setEvents(j.events);
        }
      } catch (e) {
        console.warn("Failed to fetch historical events", e);
        if (!cancelled) setEvents([]);
      }
    }
    const renderTZ = timeZone || Intl.DateTimeFormat().resolvedOptions().timeZone;
    const parts = renderTZ ? getPartsForInstant(nowTick, renderTZ) : null;
    fetchEvents(parts);
    return () => {
      cancelled = true;
    };
  }, [nowTick, timeZone]);

  function escapeHtml(str) {
    if (!str) return "";
    return str
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#039;");
  }

  function openReadMore() {
    if (!events || events.length === 0) return;
    const html = events
      .map((e) => {
        const year = e.year;
        const text = escapeHtml(e.text || (e.pages && e.pages[0] && e.pages[0].extract) || "");
        const page = e.pages && e.pages[0] ? e.pages[0] : null;
        const link = page && page.content_urls && page.content_urls.desktop && page.content_urls.desktop.page ? page.content_urls.desktop.page : null;
        return `• <strong>${year}</strong>: ${text}${link ? ` (<a href="${escapeHtml(link)}" target="_blank" rel="noreferrer">read</a>)` : ""}`;
      })
      .join("<br/><br/>");
    setModalContent(html);
    setModalOpen(true);
  }

  const renderTZ = timeZone || Intl.DateTimeFormat().resolvedOptions().timeZone;
  const parts = renderTZ ? getPartsForInstant(nowTick, renderTZ) : null;
  const timeString = parts ? `${parts.hour.padStart(2, '0')}:${parts.minute.padStart(2, '0')}:${parts.second.padStart(2, '0')}` : '--:--:--';
  const ampm = parts && parts.dayPeriod ? parts.dayPeriod.toUpperCase() : '';
  const gregDate = parts ? `${parts.month} ${parts.day}, ${parts.year}` : '';

  // prepare short items (max 3)
  const shortItems = events && events.length > 0 ? events.slice(0, 3).map((e) => {
    const year = e.year;
    const text = e.text || (e.pages && e.pages[0] && e.pages[0].extract) || "";
    const page = e.pages && e.pages[0] ? e.pages[0] : null;
    const link = page && page.content_urls && page.content_urls.desktop && page.content_urls.desktop.page ? page.content_urls.desktop.page : null;
    return { year, text, link };
  }) : [];

  return (
    <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: theme.bg, color: theme.skyBlue, padding: 24 }}>
      {/* loading overlay */}
      {loading && (
        <div style={{ position: 'fixed', left: 0, top: 0, right: 0, bottom: 0, background: 'rgba(2,6,23,0.85)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 99999 }}>
          <style>{`
            @keyframes fast-rotate { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }
          `}</style>
          <div style={{ width: 160, height: 160, borderRadius: 160, background: 'rgba(255,255,255,0.03)', display: 'flex', alignItems: 'center', justifyContent: 'center', boxShadow: '0 6px 24px rgba(0,0,0,0.6)' }}>
            {/* clock face */}
            <div style={{ position: 'relative', width: 120, height: 120, borderRadius: 120, border: '2px solid rgba(255,255,255,0.06)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              {/* minute hand */}
              <div style={{ position: 'absolute', width: 2, height: 44, background: 'rgba(155,214,255,0.95)', top: 14, transformOrigin: '50% 100%', borderRadius: 2, animation: 'fast-rotate 0.6s linear infinite' }} />
              {/* hour hand */}
              <div style={{ position: 'absolute', width: 3, height: 34, background: 'rgba(96,165,250,0.95)', top: 26, transformOrigin: '50% 100%', borderRadius: 2, animation: 'fast-rotate 0.9s linear infinite' }} />
              {/* center dot */}
              <div style={{ width: 8, height: 8, borderRadius: 8, background: theme.skyBlue, position: 'absolute' }} />
            </div>
          </div>
        </div>
      )}

      <div style={{ width: '100%', maxWidth: 720, background: theme.card, borderRadius: 14, padding: 28, boxShadow: '0 10px 30px rgba(2,6,23,0.6)', textAlign: 'center' }}>
        <input
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && searchCity(searchQuery)}
          placeholder="Enter exact city name (e.g., Tokyo, Cairo, Karachi)"
          style={{ width: '100%', padding: '12px 14px', borderRadius: 10, border: '1px solid rgba(255,255,255,0.06)', background: 'transparent', color: theme.skyBlue, outline: 'none', marginBottom: 14 }}
        />

        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 12 }}>
          {countryCode && <img src={getFlagURL(countryCode)} alt={countryName} style={{ width: 40, height: 26, borderRadius: 4 }} />}
          <h2 style={{ fontSize: 24, fontWeight: 700, margin: 0 }}>{place || 'Detecting location...'}</h2>
        </div>
        <p style={{ fontSize: 14, color: theme.muted, marginTop: 6 }}>{countryName ? `${countryName} • ${renderTZ}` : renderTZ}</p>

        <div style={{ position: 'relative', display: 'inline-block', marginTop: 18 }}>
          <span style={{ fontSize: 64, fontWeight: 800 }}>{timeString}</span>
          <span style={{ position: 'absolute', top: 0, right: -40, fontSize: 20, fontWeight: 700, color: theme.accent }}>{ampm}</span>
        </div>

        <div style={{ marginTop: 24, display: 'flex', justifyContent: 'center', gap: 20 }}>
          <div style={{ flex: 1, minWidth: 160, padding: 16, borderRadius: 12, background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(255,255,255,0.1)', textAlign: 'center' }}>
            <div style={{ fontSize: 13, color: theme.muted, marginBottom: 6 }}>Gregorian</div>
            <div style={{ fontSize: 18, fontWeight: 700 }}>{gregDate}</div>
            {shortItems.length > 0 && (
              <div style={{ marginTop: 10, fontSize: 12, color: theme.muted, textAlign: 'left' }}>
                <div style={{ display: '-webkit-box', WebkitLineClamp: 3, WebkitBoxOrient: 'vertical', overflow: 'hidden', whiteSpace: 'normal' }}>
                  {shortItems.map((it, i) => (
                    <div key={i} style={{ marginBottom: 6 }}>
                      <strong style={{ color: theme.accent }}>{it.year}</strong>: {it.text}{it.link ? ' ' : ''}
                      {it.link && (
                        <a href={it.link} target="_blank" rel="noreferrer" style={{ color: theme.skyBlue, textDecoration: 'underline' }}>read</a>
                      )}
                    </div>
                  ))}
                </div>
                <div style={{ marginTop: 8, textAlign: 'center' }}>
                  <button
                    onClick={openReadMore}
                    style={{ background: 'transparent', border: '1px solid rgba(255,255,255,0.2)', borderRadius: 8, padding: '6px 10px', color: theme.skyBlue, cursor: 'pointer' }}
                  >
                    Read more
                  </button>
                </div>
              </div>
            )}
          </div>

          <div style={{ flex: 1, minWidth: 160, padding: 16, borderRadius: 12, background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(255,255,255,0.1)', textAlign: 'center' }}>
            <div style={{ fontSize: 13, color: theme.muted, marginBottom: 6 }}>Hijri</div>
            <div style={{ fontSize: 18, fontWeight: 700 }}>{hijriApi || ''}</div>
            <div style={{ display: 'flex', justifyContent: 'center', gap: 10, marginTop: 10 }}>
              <button
                onClick={() => setHijriOffsetDays((d) => d - 1)}
                style={{ background: 'transparent', border: '1px solid rgba(255,255,255,0.2)', borderRadius: 8, padding: '6px 10px', color: theme.skyBlue, cursor: 'pointer' }}
                onMouseEnter={(e) => { e.currentTarget.style.background = theme.hover; e.currentTarget.style.color = '#fff'; }}
                onMouseLeave={(e) => { e.currentTarget.style.background = 'transparent'; e.currentTarget.style.color = theme.skyBlue; }}
              >
                −
              </button>
              <button
                onClick={() => setHijriOffsetDays((d) => d + 1)}
                style={{ background: 'transparent', border: '1px solid rgba(255,255,255,0.2)', borderRadius: 8, padding: '6px 10px', color: theme.skyBlue, cursor: 'pointer' }}
                onMouseEnter={(e) => { e.currentTarget.style.background = theme.hover; e.currentTarget.style.color = '#fff'; }}
                onMouseLeave={(e) => { e.currentTarget.style.background = 'transparent'; e.currentTarget.style.color = theme.skyBlue; }}
              >
                +
              </button>
            </div>
            <div style={{ fontSize: 12, color: theme.muted, marginTop: 8 }}>Use the ± buttons to adjust the Hijri date for local sighting differences.</div>
          </div>
        </div>

        {error && <div style={{ marginTop: 14, color: '#ff6b6b', fontSize: 13 }}>{error}</div>}
      </div>

      {/* Modal for Read more */}
      {modalOpen && (
        <div style={{ position: 'fixed', left: 0, top: 0, right: 0, bottom: 0, background: 'rgba(0,0,0,0.6)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 9999 }}>
          <div style={{ width: '90%', maxWidth: 640, background: '#071028', padding: 18, borderRadius: 12, color: theme.skyBlue }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div style={{ fontSize: 16, fontWeight: 700 }}>Events on {gregDate}</div>
              <button onClick={() => setModalOpen(false)} style={{ background: 'transparent', border: '1px solid rgba(255,255,255,0.2)', borderRadius: 8, padding: '6px 10px', color: theme.skyBlue, cursor: 'pointer' }}>Close</button>
            </div>
            <div style={{ marginTop: 12, maxHeight: '60vh', overflow: 'auto', textAlign: 'left' }} dangerouslySetInnerHTML={{ __html: modalContent }} />
          </div>
        </div>
      )}
    </div>
  );
}
