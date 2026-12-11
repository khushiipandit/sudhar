import React from 'react';
import { MapContainer, TileLayer, Marker, Popup } from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';

const createCustomIcon = (isSelected) => L.divIcon({
  className: 'custom-icon',
  iconSize: [14, 14],
  iconAnchor: [7, 7],
  html: `<div style="
    background-color: ${isSelected ? '#10b981' : '#f59e0b'};
    width: 14px;
    height: 14px;
    border-radius: 50%;
    border: 3px solid #0f172a;
    box-shadow: 0 0 10px ${isSelected ? '#10b981' : '#f59e0b'};
  "></div>`
});

export default function IndiaMap({ mines, selectedMine, onSelectMine }) {
  return (
    <div className="h-[460px] rounded-xl overflow-hidden border border-slate-800">
      <MapContainer center={[22.5937, 78.9629]} zoom={5} className="h-full w-full">
        <TileLayer
          url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
        />
        {mines.map(mine => (
          <Marker
            key={mine.id}
            position={[mine.lat, mine.lng]}
            icon={createCustomIcon(selectedMine && selectedMine.id === mine.id)}
            eventHandlers={{
              click: () => onSelectMine(mine),
            }}
          >
            <Popup>
              <div className="text-slate-900 text-xs p-1">
                <strong className="text-sm block font-bold">{mine.name}</strong>
                <span>{mine.region}</span><br />
                <span className="font-semibold text-emerald-600">Footprint: {mine.currentFootprinttCO2e} tCO2e</span>
              </div>
            </Popup>
          </Marker>
        ))}
      </MapContainer>
    </div>
  );
}