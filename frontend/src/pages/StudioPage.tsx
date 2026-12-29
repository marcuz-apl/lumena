import { useParams } from 'react-router-dom';

export function StudioPage() {
  const { templateSlug, vizSlug } = useParams();
  return <main className="p-6 text-sm text-slate-700">Studio loading: {templateSlug ?? vizSlug}</main>;
}
