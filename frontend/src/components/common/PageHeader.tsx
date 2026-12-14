import { ArrowBack } from '@mui/icons-material';
import { Avatar, Box, Button, Typography } from '@mui/material';
import type { ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import styles from './PageHeader.module.css';

type PageHeaderProps = {
  /** Page/entity title; omit for a back-button-only header. */
  title?: string;
  /** When set, renders a back button above the title row. */
  backTo?: string;
  backLabel?: string;
  /** Right-aligned content (search fields, action buttons…). */
  actions?: ReactNode;
  /** Render an initial-letter avatar before the title (entity pages). */
  avatar?: boolean;
};

const PageHeader = ({ title, backTo, backLabel = 'Retour', actions, avatar }: PageHeaderProps) => {
  const navigate = useNavigate();

  return (
    <Box className={styles.header}>
      {backTo && (
        <Button
          onClick={() => navigate(backTo)}
          className={styles.backButton}
          startIcon={<ArrowBack />}
        >
          {backLabel}
        </Button>
      )}
      {(title || actions) && (
        <Box className={styles.titleRow}>
          {avatar && title && (
            <Avatar className={styles.avatar}>{title.charAt(0).toUpperCase()}</Avatar>
          )}
          {title && (
            <Typography variant="h4" className={styles.title}>
              {title}
            </Typography>
          )}
          {actions && <Box className={styles.actions}>{actions}</Box>}
        </Box>
      )}
    </Box>
  );
};

export default PageHeader;