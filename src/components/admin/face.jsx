'use client';
import { FaceGate } from '../face';
import { AdminShell } from './screens';

export default function AdminFace({ children }) {
  return <FaceGate face="admin" bodyClass="face-admin"><AdminShell>{children}</AdminShell></FaceGate>;
}
