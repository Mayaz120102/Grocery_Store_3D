import { useEffect, useState } from "react";
import { MapContainer, TileLayer, CircleMarker, Polyline, Tooltip, useMap } from "react-leaflet";
import { api } from "../api";

const OSM = "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png";
const SAT = "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}";

// "Drone shot": start far above, then glide down onto the store over a few seconds.
function Fly({ target, run }) {
  const map = useMap();
  useEffect(() => { if (run) { map.setView(target, 5, { animate: false }); map.flyTo(target, 18, { duration: 6 }); } }, [run]);
  return null;
}

export default function MapView() {
  const [store, setStore] = useState(null);
  const [route, setRoute] = useState(null);
  const [me, setMe] = useState(null);
  const [drone, setDrone] = useState(0);
  const [msg, setMsg] = useState("");
  useEffect(() => { api.config().then((c) => setStore([c.lat, c.lng])); }, []);

  const getRoute = () => {
    setMsg("Finding your location…");
    navigator.geolocation.getCurrentPosition(async ({ coords }) => {
      try {
        const o = [coords.latitude, coords.longitude];
        const r = await fetch(`https://router.project-osrm.org/route/v1/driving/${o[1]},${o[0]};${store[1]},${store[0]}?overview=full&geometries=geojson`).then((x) => x.json());
        setMe(o); setRoute(r.routes[0].geometry.coordinates.map(([lng, lat]) => [lat, lng]));
        const km = (r.routes[0].distance / 1000).toFixed(1), min = Math.round(r.routes[0].duration / 60);
        setMsg(`${km} km · about ${min} min by car`);
      } catch { setMsg("Couldn't find a route. Try again in a moment."); }
    }, () => setMsg("Location permission was denied."));
  };

  if (!store) return <p className="glass rounded-2xl p-4">Loading map…</p>;
  return (
    <section className="glass space-y-2 rounded-3xl p-3">
      <div className="flex flex-wrap items-center gap-2">
        <button className="btn primary" onClick={getRoute}>Route from my location</button>
        <button className="btn" onClick={() => setDrone((d) => d + 1)}>Drone view</button>
        <span className="text-sm text-white/80" role="status">{msg}</span>
      </div>
      <div className="h-[60vh] overflow-hidden rounded-2xl">
        <MapContainer center={store} zoom={15} className="h-full w-full">
          <TileLayer key={drone ? "sat" : "osm"} url={drone ? SAT : OSM} attribution="© OpenStreetMap · Esri" maxZoom={19} />
          <CircleMarker center={store} radius={10} pathOptions={{ color: "#f2994a", fillOpacity: 0.9 }}><Tooltip permanent>Walk-in Grocery</Tooltip></CircleMarker>
          {me && <CircleMarker center={me} radius={7} pathOptions={{ color: "#3b6fd8" }}><Tooltip>You</Tooltip></CircleMarker>}
          {route && <Polyline positions={route} pathOptions={{ color: "#1fa38a", weight: 6 }} />}
          <Fly target={store} run={drone} />
        </MapContainer>
      </div>
    </section>
  );
}
