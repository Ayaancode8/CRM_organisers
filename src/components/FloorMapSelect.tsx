import { useEffect, useState } from 'react';
import { defaultFloor } from '../lib/floor-maps.js';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from './ui/select';

export default function FloorMapSelect() {
  const [floor, setFloor] = useState({
    value: defaultFloor.id,
    items: [{ label: defaultFloor.name, value: defaultFloor.id }],
  });

  useEffect(() => {
    const picker = document.getElementById('floor-map-picker');
    const native = document.getElementById('floor-map-native');
    const enhancement = document.getElementById('floor-map-enhancement');
    if (!picker || !(native instanceof HTMLSelectElement) || !enhancement) return;

    const syncOptions = () => setFloor({
      value: native.value,
      items: Array.from(native.options, option => ({ label: option.text, value: option.value })),
    });
    const enhance = () => {
      picker.dataset.enhanced = 'true';
      enhancement.inert = false;
      enhancement.removeAttribute('aria-hidden');
    };

    syncOptions();
    native.addEventListener('floor-options-updated', syncOptions);
    if (document.activeElement === native) native.addEventListener('blur', enhance, { once: true });
    else enhance();

    return () => {
      native.removeEventListener('floor-options-updated', syncOptions);
      native.removeEventListener('blur', enhance);
      delete picker.dataset.enhanced;
      enhancement.inert = true;
      enhancement.setAttribute('aria-hidden', 'true');
    };
  }, []);

  function selectFloor(id: string | null) {
    const native = document.getElementById('floor-map-native');
    if (!id || !(native instanceof HTMLSelectElement)) return;
    native.value = id;
    native.dispatchEvent(new Event('change', { bubbles: true }));
  }

  return (
    <Select items={floor.items} value={floor.value} onValueChange={selectFloor} modal={false}>
      <SelectTrigger id="floor-map-trigger" aria-label="Floor map">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {floor.items.map(item => <SelectItem key={item.value} value={item.value}>{item.label}</SelectItem>)}
      </SelectContent>
    </Select>
  );
}
