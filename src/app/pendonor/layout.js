'use client';
import '@/styles/donor.css';
import { FaceGate } from '@/components/face';
import DonorShell from '@/components/donor/shell';

export default function DonorLayout({ children }) {
  return <FaceGate face="donor" bodyClass="face-donor"><DonorShell>{children}</DonorShell></FaceGate>;
}
