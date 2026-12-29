import { Box, Typography } from '@mui/material';
import type { ReactNode } from 'react';
import styles from './StatCard.module.css';

type StatCardProps = {
  value: ReactNode;
  label: string;
  /** MUI color path for the value, e.g. 'primary.main' or 'success.main'. */
  valueColor?: string;
  /** White raised card with border/shadow; default is a flat slate tile. */
  raised?: boolean;
};

const StatCard = ({ value, label, valueColor, raised }: StatCardProps) => (
  <Box className={raised ? styles.raised : styles.flat}>
    <Typography
      variant={raised ? 'h3' : 'h4'}
      className={styles.value}
      sx={valueColor ? { color: valueColor } : undefined}
    >
      {value}
    </Typography>
    <Typography variant="body2" className={styles.label}>
      {label}
    </Typography>
  </Box>
);

export default StatCard;