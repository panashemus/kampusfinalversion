'use client';
import {useEffect,useRef} from 'react';
import {countries} from '@/lib/expansion';
import 'leaflet/dist/leaflet.css';
export default function ExpansionMap({counts,onSelect}:{counts:Record<string,number>;onSelect:(country:string)=>void}){
 const root=useRef<HTMLDivElement>(null);
 useEffect(()=>{let disposed=false;let map:import('leaflet').Map|undefined;
 void (async()=>{const L=await import('leaflet');if(disposed||!root.current)return;map=L.map(root.current,{scrollWheelZoom:false,minZoom:0,maxZoom:5}).setView([12,15],root.current.clientWidth<600?0:1);map.attributionControl.addAttribution('Natural Earth · country-level interest');const response=await fetch('/expansion/world.geojson');const geo=await response.json();if(disposed)return;L.geoJSON(geo,{style:{color:'#4b7362',weight:0.5,fillColor:'#14392c',fillOpacity:1}}).addTo(map);for(const c of countries){const count=counts[c.code];if(!count)continue;const marker=L.circleMarker([c.lat,c.lng],{radius:Math.min(24,6+Math.sqrt(count)*2),color:'#e5c982',weight:2,fillOpacity:0.8,fillColor:'#FFDE4D'}).addTo(map);const label=document.createElement('span');label.textContent=c.name+': '+count;marker.bindTooltip(label).on('click',()=>onSelect(c.code));}map.invalidateSize();})().catch(()=>{if(root.current)root.current.setAttribute('aria-label','Map unavailable. Use country rankings below.');});
 return()=>{disposed=true;map?.remove();};},[counts,onSelect]);
 return <div ref={root} role="region" aria-label="Country-level demand map. Use country ranking buttons for keyboard navigation." className="expansion-map h-72 rounded-xl bg-[#0d1812] border border-white/20 relative z-0"/>;
}
