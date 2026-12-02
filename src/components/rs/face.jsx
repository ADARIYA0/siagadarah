'use client';
import { FaceGate } from '../face';
import RsShell from './shell';

export default function RsFace({ children }) {
  return <FaceGate face="nakes" bodyClass="face-rs"><RsShell>{children}</RsShell></FaceGate>;
}
