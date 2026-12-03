import { useEffect, useRef, useState } from "react";
import mapboxgl from "mapbox-gl";
import "mapbox-gl/dist/mapbox-gl.css";
import { api } from "../api";
import LeafletMap from "./MapView";

const TOKEN = import.meta.env.VITE_MAPBOX_TOKEN;
const DASH = [[0, 4, 3], [0.5, 4, 2.5], [1, 4, 2], [1.5, 4, 1.5], [2, 4, 1], [2.5, 4, 0.5], [3, 4, 0], [0, 0.5, 3, 3.5], [0, 1, 3, 3], [0, 1.5, 3, 2.5], [0, 2, 3, 2], [0, 2.5, 3, 1.5], [0, 3, 3, 1], [0, 3.5, 3, 0.5]];
const emoji = (e) => { const d = document.createElement("div"); d.textContent = e; d.style.fontSize = "34px"; return d; };
const feat = (coordinates) => ({ type: "Feature", geometry: { type: "LineString", coordinates } });
// A smooth curved line (quadratic Bezier) from home to the store
const arc = (a, b) => {
  const c = [(a[0] + b[0]) / 2 - (b[1] - a[1]) * 0.3, (a[1] + b[1]) / 2 + (b[0] - a[0]) * 0.3];
  return Array.from({ length: 61 }, (_, i) => { const t = i / 60, u = 1 - t; return [u * u * a[0] + 2 * u * t * c[0] + t * t * b[0], u * u * a[1] + 2 * u * t * c[1] + t * t * b[1]]; });
};

function Mapbox3D({ open }) {
  const box = useRef(), map = useRef(), st = useRef({}), [msg, setMsg] = useState("");

  useEffect(() => {
    mapboxgl.accessToken = TOKEN;
    let dead = false;
    api.config().then((c) => {
      if (dead) return;
      const store = [c.lng, c.lat], m = (map.current = new mapboxgl.Map({ container: box.current, style: "mapbox://styles/mapbox/standard", center: store, zoom: 16.5, pitch: 65, bearing: -25, antialias: true }));
      st.current.store = store;
      m.addControl(new mapboxgl.NavigationControl());
      m.on("style.load", () => m.setConfigProperty("basemap", "lightPreset", "dusk"));
      const hi = new mapboxgl.Popup({ closeButton: false, closeOnClick: false, offset: 30 }).setText(open ? "Welcome! We're open. Come on in." : "Sorry, we're closed right now.");
      new mapboxgl.Marker({ element: emoji("🧑‍💼") }).setLngLat(store).setPopup(hi).addTo(m).togglePopup();
    });
    return () => { dead = true; cancelAnimationFrame(st.current.fly); cancelAnimationFrame(st.current.dash); map.current?.remove(); };
  }, []);

  const route = () => {
    setMsg("Allow location access in your browser…");
    navigator.geolocation.getCurrentPosition(async ({ coords }) => {
      const m = map.current, store = st.current.store, home = [coords.longitude, coords.latitude];
      try {
        const r = await fetch(`https://api.mapbox.com/directions/v5/mapbox/driving/${home};${store}?geometries=geojson&overview=full&access_token=${TOKEN}`).then((x) => x.json());
        const rt = r.routes?.[0];
        if (!rt) return setMsg("No route found.");
        const line = (id, coordinates, paint) => {
          if (m.getSource(id)) return m.getSource(id).setData(feat(coordinates));
          m.addSource(id, { type: "geojson", data: feat(coordinates) });
          m.addLayer({ id, type: "line", source: id, slot: "top", layout: { "line-cap": "round", "line-join": "round" }, paint });
        };
        line("route", rt.geometry.coordinates, { "line-color": "#1fa38a", "line-width": 8, "line-emissive-strength": 1 });
        line("arc", arc(home, store), { "line-color": "#f2994a", "line-width": 4, "line-dasharray": DASH[0], "line-emissive-strength": 1 });
        cancelAnimationFrame(st.current.dash);
        const tick = (ts) => { m.getLayer("arc") && m.setPaintProperty("arc", "line-dasharray", DASH[Math.floor((ts / 60) % DASH.length)]); st.current.dash = requestAnimationFrame(tick); };
        tick(0);
        if (!st.current.me) st.current.me = new mapboxgl.Marker({ element: emoji("🧍") }).setLngLat(home).setPopup(new mapboxgl.Popup({ offset: 30 }).setText("That's you, at home")).addTo(m);
        st.current.me.setLngLat(home);
        st.current.coords = rt.geometry.coordinates;
        m.fitBounds([home, store], { padding: 90, pitch: 55, duration: 2500 });
        setMsg(`${(rt.distance / 1000).toFixed(1)} km · about ${Math.round(rt.duration / 60)} min by car`);
      } catch { setMsg("Couldn't load the route. Check your Mapbox token."); }
    }, () => setMsg("Location permission was denied."));
  };

  const fly = () => {
    const m = map.current, pts = st.current.coords;
    if (!pts) return setMsg("Create the route first.");
    cancelAnimationFrame(st.current.fly);
    let i = 0;
    const step = () => {
      if (i >= pts.length - 1) return;
      const a = pts[i], b = pts[Math.min(i + 4, pts.length - 1)];
      m.jumpTo({ center: a, bearing: (Math.atan2((b[0] - a[0]) * Math.cos((a[1] * Math.PI) / 180), b[1] - a[1]) * 180) / Math.PI, pitch: 72, zoom: 17.5 });
      i += 2; st.current.fly = requestAnimationFrame(step);
    };
    step();
  };

  const drone = () => {
    cancelAnimationFrame(st.current.fly);
    const m = map.current, center = st.current.store;
    m.jumpTo({ center, zoom: 3, pitch: 0, bearing: 0 });
    m.flyTo({ center, zoom: 18.3, pitch: 70, bearing: -30, duration: 9000, curve: 1.6, essential: true });
  };

  return (
    <section className="glass space-y-2 rounded-3xl p-3">
      <div className="flex flex-wrap items-center gap-2">
        <button className="btn primary" onClick={route}>Route from my home</button>
        <button className="btn" onClick={fly}>Fly the route</button>
        <button className="btn" onClick={drone}>Drone view</button>
        <span className="text-sm text-white/80" role="status">{msg}</span>
      </div>
      <div ref={box} className="h-[65vh] overflow-hidden rounded-2xl" />
    </section>
  );
}

export default function MapEntry({ open }) {
  return TOKEN ? <Mapbox3D open={open} /> : (
    <>
      <p className="glass mb-2 rounded-xl p-3 text-sm">Add your Mapbox token as VITE_MAPBOX_TOKEN in frontend/.env to get the 3D map. Showing the basic map for now.</p>
      <LeafletMap />
    </>
  );
}
