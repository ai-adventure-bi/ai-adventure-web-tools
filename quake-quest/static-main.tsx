import React from 'react';
import { createRoot } from 'react-dom/client';
import './app/globals.css';
import QuakeQuest from './app/page';

createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <a className="studio-home-link" href="/">Studio home</a>
    <QuakeQuest />
  </React.StrictMode>,
);
