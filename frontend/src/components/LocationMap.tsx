import { useState } from "react";
import { MapPin } from "lucide-react";
import { useLang } from "../contexts/LanguageContext";
import Modal from "./Modal";

interface Props {
  location: string;
  className?: string;
}

// Approximate lat/lon for known Aruba areas
const AREA_COORDS: Record<string, [number, number]> = {
  "Babijn":         [12.540645, -69.994163],
  "Barcadera":      [12.482954, -69.989916],
  "Bubali":         [12.552396, -70.048419],
  "Bushiri":        [12.539316, -70.048636],
  "Catiri":         [12.543221, -70.016148],
  "Dakota":         [12.513267, -70.022359],
  "Punta Brabo":    [12.547767, -70.058225],
  "Madiki":         [12.528580, -70.040636],
  "Noord":          [12.563350, -70.032058],
  "Oranjestad":     [12.520102, -70.037133],
  "Palm Beach":     [12.568921, -70.042718],
  "Paradera":       [12.535126, -70.006878],
  "Piedra Plat":    [12.525197, -69.992029],
  "Ponton":         [12.537419, -70.030974],
  "Pos Chikito":    [12.464947, -69.964812],
  "San Nicolas":    [12.436142, -69.910839],
  "Santa Cruz":     [12.509444, -69.980974],
  "Savaneta":       [12.451928, -69.950037],
  "Tanki Flip":     [12.545861, -70.030650],
  "Tanki Leendert": [12.542426, -70.026199],
  "Tierra del Sol": [12.603617, -70.042606],
  "Washington":     [12.558909, -70.037101],
  "Westpunt":       [12.592513, -70.038169],
};

export default function LocationMap({ location, className = "" }: Props) {
  const { t } = useLang();
  const [open, setOpen] = useState(false);
  const coords = AREA_COORDS[location];

  // No map for areas we have no position for: a pin in the wrong place is worse than none
  if (!coords) return <Label location={location} className={className} />;

  const [lat, lon] = coords;
  const d = 0.045;
  const bbox = `${lon - d},${lat - d},${lon + d},${lat + d}`;
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} title={t.showOnMap} className="hover:text-ocean-600 hover:underline transition-colors">
        <Label location={location} className={className} />
      </button>
      {open && (
        <Modal title={`${location}, Aruba`} onClose={() => setOpen(false)} className="max-w-lg">
          <iframe
            title={t.mapOf.replace("{name}", location)}
            src={`https://www.openstreetmap.org/export/embed.html?bbox=${bbox}&layer=mapnik&marker=${lat},${lon}`}
            className="w-full h-72 border-0 rounded-lg"
          />
          <div className="mt-3 text-xs text-gray-500 flex items-center justify-between gap-3">
            <span>{t.approximateLocation}</span>
            <a
              href={`https://www.openstreetmap.org/search?query=${encodeURIComponent(`${location}, Aruba`)}`}
              target="_blank"
              rel="noopener noreferrer"
              className="text-ocean-600 hover:underline"
            >
              {t.openInOsm}
            </a>
          </div>
        </Modal>
      )}
    </>
  );
}

function Label({ location, className }: { location: string; className: string }) {
  return (
    <span className={`flex items-center gap-1 ${className}`}>
      <MapPin className="w-4 h-4 shrink-0" aria-hidden />
      <span>{location}</span>
    </span>
  );
}
