import { localId } from "../services/localProfessional";
import { useEffect, useState, useRef } from "react";
import L from "leaflet";
import {
  MapContainer,
  TileLayer,
  useMap,
  Circle,
  CircleMarker,
} from "react-leaflet";
import "leaflet/dist/leaflet.css";
import "leaflet.markercluster";
import "leaflet.markercluster/dist/MarkerCluster.css";
import "leaflet.markercluster/dist/MarkerCluster.Default.css";
import {
  formatDistance,
  type Place,
  type Point,
  type Person,
} from "./useNearby";
type Props = {
  school?: boolean;
  localOnly?: boolean;
  coverage?: boolean;
  place?: Place;
  radius: number;
  items: Person[];
  selected: string;
  select: (id: string) => void;
  choose: (p: Place) => void;
  onLocate: () => void;
  locating: boolean;
};
const tiles = {
  url:
    import.meta.env.VITE_MAP_TILE_URL ||
    "https://tile.openstreetmap.org/{z}/{x}/{y}.png",
  attribution:
    import.meta.env.VITE_MAP_ATTRIBUTION ||
    '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
};
const position = (p: Point): L.LatLngTuple => [p.latitude, p.longitude];
function focus(map: L.Map, p: Place | undefined, r: number) {
  if (p)
    map.fitBounds(L.latLng(...position(p)).toBounds(r * 2000), {
      animate: false,
    });
  else
    map.fitBounds(
      [
        [-34, -74],
        [6, -34],
      ],
      { animate: false },
    );
}
function Pins({ place, radius, items, selected, select, school }: Props) {
  const map = useMap();
  const layer = useRef<L.MarkerClusterGroup | null>(null);
  const pins = useRef(new Map<string, L.Marker>());
  useEffect(() => {
    focus(map, place, radius);
    const observer = new ResizeObserver(() => map.invalidateSize());
    observer.observe(map.getContainer());
    return () => observer.disconnect();
  }, [map, place, radius]);
  useEffect(() => {
    const group = L.markerClusterGroup({
      maxClusterRadius: 40,
      showCoverageOnHover: false,
    }).addTo(map);
    layer.current = group;
    const markers = pins.current;
    items.forEach((p, i) => {
      const icon = L.divIcon({
        className:
          "professional-marker" + (school ? " rw-" + p.availability : ""),
        html: String(i + 1),
        iconSize: [34, 34],
      });
      const label = p.id === localId ? p.name + " (teste)" : p.name;
      const pin = L.marker(position(p), { icon, title: label, alt: label });
      pin.on("click", () => select(p.id));
      const box = document.createElement("div");
      box.textContent =
        label +
        " · " +
        p.categories.join(", ") +
        " · " +
        formatDistance(p.distanceMeters) +
        (school
          ? " · R$ " +
            p.startingPrice +
            " · " +
            {
              AVAILABLE: "Disponível",
              BUSY: "Ocupado",
              OFFLINE: "Indisponível",
            }[p.availability]
          : "") +
        " ";
      const link = document.createElement("a");
      link.href = "/profissionais/" + p.id;
      link.textContent = "Ver perfil";
      box.append(link);
      pin.bindPopup(box);
      group.addLayer(pin);
      markers.set(p.id, pin);
    });
    return () => {
      markers.clear();
      map.removeLayer(group);
    };
  }, [map, items, select, school]);
  useEffect(() => {
    const group = layer.current;
    const pin = pins.current.get(selected);
    if (!group || !pin) return;
    let active = true;
    group.zoomToShowLayer(pin, () => {
      if (active) {
        pin.getElement()?.classList.add("highlighted");
        pin.openPopup();
      }
    });
    return () => {
      active = false;
      pin.getElement()?.classList.remove("highlighted");
    };
  }, [items, selected]);
  return place ? (
    <>
      <Circle
        center={position(place)}
        radius={radius * 1000}
        pathOptions={{ color: "#277BFF", weight: 2, fillOpacity: 0.06 }}
      />
      <CircleMarker
        center={position(place)}
        radius={6}
        pathOptions={{ fillColor: "#193D68", fillOpacity: 1, color: "white" }}
      />
    </>
  ) : null;
}
export default function ProfessionalMap(props: Props) {
  const [map, setMap] = useState<L.Map | null>(null);
  const [error, fail] = useState(false);
  useEffect(() => {
    if (map)
      map
        .getContainer()
        .classList.toggle(
          "rw-local",
          !!props.school && !!(props.localOnly || error),
        );
  }, [map, error, props.localOnly, props.school]);
  return (
    <>
      <MapContainer
        className="professional-map"
        ref={setMap}
        center={[0, 0]}
        zoom={2}
        maxZoom={19}
        scrollWheelZoom={false}
      >
        {!props.localOnly && !(props.school && error) && (
          <TileLayer
            {...tiles}
            eventHandlers={{ tileerror: () => fail(true) }}
          />
        )}
        <Pins {...props} />
      </MapContainer>
      {props.school && (props.localOnly || error) && (
        <p role="status">Mapa esquemático local · sem ruas · © OpenStreetMap</p>
      )}
      {error && !props.school && (
        <small role="alert">
          Mapa parcialmente indisponível. Use a lista de profissionais.
        </small>
      )}
      <div className="geo-actions">
        <button
          disabled={!map}
          onClick={() => {
            if (map) {
              const p = map.getCenter().wrap();
              props.choose({
                latitude: p.lat,
                longitude: p.lng,
                label: "Centro do mapa",
              });
            }
          }}
        >
          {props.coverage ? "Escolher este centro" : "Buscar nesta área"}
        </button>
        {!props.coverage && (
          <button
            className="map-recenter"
            aria-label="Centralizar na minha localização"
            title="Centralizar na minha localização"
            disabled={props.locating}
            onClick={props.onLocate}
          >
            <svg
              width="28"
              height="28"
              viewBox="0 0 24 24"
              aria-hidden="true"
              fill="none"
            >
              <g stroke="currentColor" strokeWidth="2" strokeLinecap="round">
                <circle cx="12" cy="12" r="8" />
                <path d="M12 2v2m0 16v2M2 12h2m16 0h2" />
              </g>
              <circle cx="12" cy="12" r="3" fill="currentColor" />
            </svg>
          </button>
        )}
      </div>
      {props.coverage ? (
        <small>O círculo mostra a cobertura aproximada.</small>
      ) : (
        <small>
          {props.school &&
            "Verde indica disponível, laranja indica ocupado e cinza indica indisponível. "}
          O círculo indica o raio de busca. Os números mostram regiões de
          atendimento. As distâncias são em linha reta até o centro da região.
        </small>
      )}
    </>
  );
}
