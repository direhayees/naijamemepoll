import { useEffect, useMemo, useState } from "react";
import { geoIdentity, geoPath } from "d3-geo";

const W = 600;
const H = 560;
const NO_VOTES = "#e5e9e1";
const TIE = "#9aa89f";

const ALIASES = {
  federalcapitalterritory: "fct",
  abujafederalcapitalterritory: "fct",
  abuja: "fct",
  nassarawa: "nasarawa",
};

const norm = (s = "") => {
  const k = s
    .toLowerCase()
    .replace(/\bstate\b/g, "")
    .replace(/[^a-z]/g, "");
  return ALIASES[k] || k;
};

const nameOf = (f) =>
  f.properties.adm1_name ||
  f.properties.shapeName ||
  f.properties.NAME_1 ||
  f.properties.name ||
  f.properties.state ||
  "";

function leaderOf(s) {
  if (!s) return null;
  let id = null;
  let best = 0;
  let tie = false;
  for (const [cid, c] of Object.entries(s.counts)) {
    if (c > best) {
      id = cid;
      best = c;
      tie = false;
    } else if (c === best) {
      tie = true;
    }
  }
  return { id, best, tie };
}

export default function NigeriaMap({ candidates = [], byState = [] }) {
  const [geo, setGeo] = useState(null);
  const [failed, setFailed] = useState(false);
  const [selected, setSelected] = useState("");

  useEffect(() => {
    fetch("/nigeria-states.geojson")
      .then((r) => r.json())
      .then(setGeo)
      .catch(() => setFailed(true));
  }, []);

  // votes per state: { key: { total, counts: { candidateId: n } } }
  const stats = useMemo(() => {
    const m = {};
    byState.forEach(({ state, candidateId, count }) => {
      const k = norm(state);
      if (!m[k]) m[k] = { total: 0, counts: {} };
      m[k].counts[candidateId] = count;
      m[k].total += count;
    });
    return m;
  }, [byState]);

  const shapes = useMemo(() => {
    if (!geo) return [];
    const projection = geoIdentity().reflectY(true).fitSize([W, H], geo);
    const path = geoPath(projection);
    return geo.features.map((f) => ({
      key: norm(nameOf(f)),
      name: nameOf(f),
      d: path(f) || "",
    }));
  }, [geo]);

  // warn if a voted state has no matching shape on the map
  useEffect(() => {
    if (!shapes.length) return;
    const known = new Set(shapes.map((s) => s.key));
    const missing = Object.keys(stats).filter((k) => !known.has(k));
    if (missing.length) {
      console.warn("Map: no shape matches these voted states:", missing);
    }
  }, [shapes, stats]);

  const colorOf = (id) => candidates.find((c) => c._id === id)?.color || TIE;
  const selectedShape = shapes.find((s) => s.key === selected);
  const selectedStats = stats[selected];
  const selLead = leaderOf(selectedStats);
  const selCand =
    selLead && !selLead.tie
      ? candidates.find((c) => c._id === selLead.id)
      : null;

  // draw the selected state last so its outline sits on top
  const drawOrder = [...shapes].sort(
    (a, b) => Number(a.key === selected) - Number(b.key === selected),
  );

    const leaderIds = new Set(
    Object.values(stats)
      .map(leaderOf)
      .filter((l) => l && !l.tie)
      .map((l) => l.id),
  );
  const hasTie = Object.values(stats).some((s) => leaderOf(s)?.tie);

  if (failed) {
    return (
      <p className="empty">
        Could not load the map file. Check client/public/nigeria-states.geojson.
      </p>
    );
  }
  if (!geo) return <p className="empty">Loading map...</p>;

  return (
    <div className="map-wrap">
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="map"
        role="group"
        aria-label="Map of Nigeria showing the leading candidate in each state"
      >
        {drawOrder.map((s) => {
          const st = stats[s.key];
          const lead = leaderOf(st);
          let fill = NO_VOTES;
          let opacity = 1;
          if (lead) {
            fill = lead.tie ? TIE : colorOf(lead.id);
            opacity = lead.tie ? 1 : 0.45 + 0.55 * (lead.best / st.total);
          }
          const label = st
            ? `${s.name}: ${st.total} ${st.total === 1 ? "vote" : "votes"}`
            : `${s.name}: no votes yet`;

          return (
            <path
              key={s.name}
              d={s.d}
              fill={fill}
              fillOpacity={opacity}
              stroke="#13241a"
              strokeWidth={selected === s.key ? 2.5 : 0.75}
              vectorEffect="non-scaling-stroke"
              strokeLinejoin="round"
              tabIndex={0}
              role="button"
              aria-label={label}
              onClick={() => setSelected(s.key)}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  setSelected(s.key);
                }
              }}
            />
          );
        })}
      </svg>

      <div className="state-detail" role="status">
        {!selected && <p>Tap a state to see who is leading.</p>}

        {selected && (
          <>
            <h3>{selectedShape?.name || "State"}</h3>

            {!selectedStats && <p>No votes from this state yet.</p>}

            {selectedStats && selLead?.tie && (
              <p>
                Tied for the lead with {selLead.best}{" "}
                {selLead.best === 1 ? "vote" : "votes"} each.{" "}
                {selectedStats.total} in total.
              </p>
            )}

            {selectedStats && selCand && (
              <p className="lead-line">
                <i style={{ background: selCand.color }} />
                <span>
                  <b>{selCand.name}</b> leads with {selLead.best} of{" "}
                  {selectedStats.total}{" "}
                  {selectedStats.total === 1 ? "vote" : "votes"}
                </span>
              </p>
            )}
          </>
        )}
      </div>

            <ul className="legend">
        {candidates
          .filter((c) => leaderIds.has(c._id))
          .map((c) => (
            <li key={c._id}>
              <i style={{ background: c.color }} />
              {c.name}
            </li>
          ))}
        {hasTie && (
          <li>
            <i style={{ background: TIE }} />
            Tied
          </li>
        )}
        <li>
          <i style={{ background: NO_VOTES }} />
          No votes yet
        </li>
      </ul>
    </div>
  );
}