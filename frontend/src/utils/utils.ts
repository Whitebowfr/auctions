import { Enchere } from "../../../types";
import { EventBusy, Today, Schedule, EventAvailable, Event, History } from '@mui/icons-material';
import type { ElementType } from 'react';

interface auctionTimeStatus {
  label: string,
  color: 'default' | 'success' | 'warning' | 'info' | 'primary' | 'error',
  icon: ElementType,
  /** Days until the sale (negative = past); null when undated. */
  daysDiff: number | null
}

export function getAuctionTimeStatus(enchere: Enchere): auctionTimeStatus {
  if (!enchere.date) {
    return { label: 'Aucune date', color: 'default', icon: EventBusy, daysDiff: null };
  }

  const auctionDate = new Date(enchere.date);
  const today = new Date();

  // Reset time to compare only dates
  const auctionDateOnly = new Date(auctionDate.getFullYear(), auctionDate.getMonth(), auctionDate.getDate());
  const todayOnly = new Date(today.getFullYear(), today.getMonth(), today.getDate());

  const timeDiff = auctionDateOnly.getTime() - todayOnly.getTime();
  const daysDiff = Math.ceil(timeDiff / (1000 * 3600 * 24));

  if (daysDiff === 0) {
    return { label: "Aujourd'hui", color: 'success', icon: Today, daysDiff };
  } else if (daysDiff === 1) {
    return { label: 'Demain', color: 'warning', icon: Schedule, daysDiff };
  } else if (daysDiff > 0 && daysDiff <= 7) {
    return { label: `Dans ${daysDiff} jours`, color: 'primary', icon: EventAvailable, daysDiff };
  } else if (daysDiff > 7) {
    return { label: `Dans ${Math.ceil(daysDiff / 7)} semaines`, color: 'primary', icon: Event, daysDiff };
  } else if (daysDiff === -1) {
    return { label: 'Hier', color: 'error', icon: History, daysDiff };
  } else if (daysDiff < -1 && daysDiff >= -7) {
    return { label: `Il y a ${Math.abs(daysDiff)} jours`, color: 'error', icon: History, daysDiff };
  } else {
    return { label: `Il y a ${Math.ceil(Math.abs(daysDiff) / 7)} semaines`, color: 'error', icon: History, daysDiff };
  }
};

export const getRootUrl = () => process.env.REACT_APP_URL || "http://localhost:8080"
