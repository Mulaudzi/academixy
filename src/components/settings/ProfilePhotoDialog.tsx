import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';

const outputSize = 512;

export function ProfilePhotoDialog({ source, editing, canCrop, onEdit, onClose, onCrop }: {
  source: string;
  editing: boolean;
  canCrop: boolean;
  onEdit: () => void;
  onClose: () => void;
  onCrop: (file: File) => void;
}) {
  return <Dialog open onOpenChange={open => { if (!open) onClose(); }}>
    <DialogContent>
      <DialogHeader>
        <DialogTitle>{editing ? 'Crop profile picture' : 'Profile picture'}</DialogTitle>
        <DialogDescription>{editing ? 'Zoom and position the photo. Use the preview to check the result.' : 'View your full profile picture.'}</DialogDescription>
      </DialogHeader>
      {editing ? <PhotoCrop key={source} source={source} onCrop={onCrop} onClose={onClose} /> : <>
        <img src={source} alt="Your profile picture" className="mx-auto max-h-[65vh] max-w-full rounded-lg object-contain" />
        {canCrop && <Button onClick={onEdit}>Crop picture</Button>}
      </>}
    </DialogContent>
  </Dialog>;
}

function PhotoCrop({ source, onCrop, onClose }: {
  source: string;
  onCrop: (file: File) => void;
  onClose: () => void;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const active = useRef(false);
  const [image, setImage] = useState<HTMLImageElement | null>(null);
  const [zoom, setZoom] = useState(1);
  const [horizontal, setHorizontal] = useState(0);
  const [vertical, setVertical] = useState(0);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    active.current = true;
    const next = new Image();
    next.onload = () => {
      if (next.naturalWidth > 4096 || next.naturalHeight > 4096) {
        setError('Choose a photo no larger than 4096 × 4096 pixels.');
        return;
      }
      setImage(next);
    };
    next.onerror = () => setError('This picture could not be opened.');
    next.src = source;
    return () => { active.current = false; next.onload = null; next.onerror = null; };
  }, [source]);

  useEffect(() => {
    const ctx = canvas.current?.getContext('2d');
    if (!image || !ctx) return;
    const { naturalWidth: width, naturalHeight: height } = image;
    const edge = Math.min(width, height) / zoom;
    const x = (width - edge) * (horizontal + 100) / 200;
    const y = (height - edge) * (vertical + 100) / 200;
    ctx.clearRect(0, 0, outputSize, outputSize);
    ctx.drawImage(image, x, y, edge, edge, 0, 0, outputSize, outputSize);
  }, [image, zoom, horizontal, vertical]);

  function finishCrop() {
    if (!canvas.current || !image || saving) return;
    setSaving(true);
    canvas.current.toBlob(blob => {
      if (!active.current) return;
      if (blob) onCrop(new File([blob], 'profile-photo.png', { type: 'image/png' }));
      else {
        setError('The crop could not be saved. Try again.');
        setSaving(false);
      }
    }, 'image/png');
  }

  return <div className="space-y-4">
    <canvas ref={canvas} width={outputSize} height={outputSize} aria-label="Cropped picture preview"
      className="mx-auto aspect-square w-40 rounded-full border bg-muted sm:w-52" />
    {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
    <fieldset disabled={!image || saving} className="grid gap-3">
      <label className="grid gap-1 text-sm">Zoom
        <input type="range" min="1" max="3" step="0.05" value={zoom} onChange={event => setZoom(event.currentTarget.valueAsNumber)} />
      </label>
      <label className="grid gap-1 text-sm">Horizontal position
        <input type="range" min="-100" max="100" value={horizontal} onChange={event => setHorizontal(event.currentTarget.valueAsNumber)} />
      </label>
      <label className="grid gap-1 text-sm">Vertical position
        <input type="range" min="-100" max="100" value={vertical} onChange={event => setVertical(event.currentTarget.valueAsNumber)} />
      </label>
    </fieldset>
    <div className="flex flex-wrap justify-end gap-2">
      <Button variant="outline" onClick={onClose}>Cancel</Button>
      <Button disabled={!image || saving} onClick={finishCrop}>Use cropped picture</Button>
    </div>
  </div>;
}
