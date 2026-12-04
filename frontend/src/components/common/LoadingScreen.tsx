import { LoaderCircle } from 'lucide-react';

export function LoadingScreen() {
  return (
    <div className="loading-screen">
      <LoaderCircle className="spin" size={26} />
      <span>Connecting to control plane</span>
    </div>
  );
}
