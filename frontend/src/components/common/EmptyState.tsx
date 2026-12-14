import InboxIcon from '@mui/icons-material/Inbox';
import { Box, Typography } from '@mui/material';
import type { SxProps, Theme } from '@mui/material/styles';
import type { ReactNode } from 'react';
import styles from './EmptyState.module.css';

type EmptyStateProps = {
  title: string;
  description?: string;
  /** Icon node; defaults to an inbox icon. */
  icon?: ReactNode;
  /** Smaller padding/typography — for use inside table cells. */
  compact?: boolean;
  sx?: SxProps<Theme>;
};

const EmptyState = ({ title, description, icon, compact, sx }: EmptyStateProps) => (
  <Box className={compact ? styles.compact : styles.block} sx={sx}>
    <Box className={styles.icon}>
      {icon ?? <InboxIcon sx={{ fontSize: compact ? 40 : 64 }} />}
    </Box>
    <Typography variant={compact ? 'body1' : 'h6'} className={styles.title}>
      {title}
    </Typography>
    {description && (
      <Typography variant="body2" className={styles.description}>
        {description}
      </Typography>
    )}
  </Box>
);

export default EmptyState;