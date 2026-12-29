import DeleteIcon from '@mui/icons-material/Delete';
import EventIcon from '@mui/icons-material/Event';
import PlaceIcon from '@mui/icons-material/Place';
import PictureAsPdfIcon from '@mui/icons-material/PictureAsPdf';
import {
  Box,
  Button,
  Card,
  CardActions,
  CardContent,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Grid,
  IconButton,
  Skeleton,
  TextField,
  Tooltip,
  Typography
} from '@mui/material';
import { DatePicker } from '@mui/x-date-pickers/DatePicker';
import dayjs from 'dayjs';
import { useState, type MouseEvent } from 'react';
import { Enchere } from '../../../../types.ts';
import { useNavigate } from 'react-router-dom';
import ErrorAlert from '../../components/common/ErrorAlert.tsx';
import EmptyState from '../../components/common/EmptyState.tsx';
import PageHeader from '../../components/common/PageHeader.tsx';
import ClosingReportDialog from '../../components/auctions/ClosingReportDialog.tsx';
import cardStyles from '../../components/ModernCard.module.css';
import dialogStyles from '../../components/ModernDialog.module.css';
import { useAuction } from '../../context/AuctionContext.tsx';
import { formatDate, formatCurrency } from '../../utils/formatters.ts';
import { getAuctionTimeStatus } from '../../utils/utils.ts';
import styles from './AuctionManagement.module.css';

const AuctionManagement = () => {
  const navigate = useNavigate();
  const { encheres, addEnchere, deleteEnchere, loading, error, loadEncheres, confirm } = useAuction();
  const [open, setOpen] = useState(false);
  const [formData, setFormData] = useState<{
    name: string;
    date: Date | null;
    address: string;
  }>({
    name: '',
    date: new Date(),
    address: ''
  });
  const [submitting, setSubmitting] = useState(false);

  // ── Closing report dialog ───────────────────────────────────────────────
  const [reportDialogOpen, setReportDialogOpen] = useState(false);
  const [reportEnchere, setReportEnchere] = useState<Enchere | null>(null);

  const handleOpenReport = (e: MouseEvent, enchere: Enchere) => {
    e.stopPropagation();
    setReportEnchere(enchere);
    setReportDialogOpen(true);
  };
  // ─────────────────────────────────────────────────────────────────────

  const handleSubmit = async () => {
    try {
      setSubmitting(true);
      await addEnchere({ ...formData, date: formData.date!.toISOString() });
      setFormData({ name: '', date: new Date(), address: '' });
      setOpen(false);
    } catch (error) {
      console.error('Failed to create enchere:', error);
    } finally {
      setSubmitting(false);
    }
  };

  const handleViewAuction = (enchere: Enchere) => {
    navigate(`/auction/${enchere.id}`);
  };

  const isLoadingList = loading && encheres.length === 0;

  // Group by recency so the workspace shows what matters now (#4)
  const isPast = (enchere: Enchere) => {
    const d = getAuctionTimeStatus(enchere).daysDiff;
    return d != null && d < 0;
  };
  const upcoming = encheres.filter(e => !isPast(e));
  const past = encheres.filter(e => isPast(e));

  const renderCard = (enchere: Enchere) => {
    const timeStatus = getAuctionTimeStatus(enchere);
    const past = isPast(enchere);
    return (
      <Card
        key={enchere.id}
        className={cardStyles.modernCard}
        sx={{
          borderTop: 4,
          borderColor: timeStatus.color === 'default' ? 'divider' : `${timeStatus.color}.main`,
        }}
      >
        <CardContent className={cardStyles.cardContent}>
          <Typography variant="h6" className={cardStyles.cardTitle}>
            {enchere.name}
          </Typography>

          <Typography variant="body2" sx={{ color: 'text.secondary', mb: 1, display: 'flex', alignItems: 'center', gap: 1 }}>
            <EventIcon fontSize="small" /> {formatDate(enchere.date)}
          </Typography>
          <Typography variant="body2" sx={{ color: 'text.secondary', mb: 2, display: 'flex', alignItems: 'center', gap: 1 }}>
            <PlaceIcon fontSize="small" /> {enchere.address}
          </Typography>

          <Box className={cardStyles.chipContainer}>
            {past ? (
              <Chip
                label={`Total adjugé ${formatCurrency(enchere.totalSold ?? 0)}`}
                size="small"
                color="success"
                variant="outlined"
                className={cardStyles.modernChip}
              />
            ) : (
              <>
                <Chip
                  label={`${enchere.participantAmount} Participants`}
                  size="small"
                  className={cardStyles.modernChip}
                />
                <Chip
                  label={`${enchere.bundleAmount} Lots`}
                  size="small"
                  className={cardStyles.modernChip}
                />
              </>
            )}
          </Box>

          <Chip
            icon={<timeStatus.icon fontSize="small" />}
            label={timeStatus.label}
            color={timeStatus.color}
            className={cardStyles.modernChip}
            sx={{ mt: 1 }}
          />
        </CardContent>
        <CardActions className={cardStyles.cardActions}>
          <Button
            size="small"
            onClick={(e) => {
              e.stopPropagation();
              handleViewAuction(enchere);
            }}
            color="primary"
            variant="outlined"
          >
            Voir le détail
          </Button>
          <Button
            size="small"
            variant="outlined"
            color="secondary"
            startIcon={<PictureAsPdfIcon />}
            onClick={(e) => handleOpenReport(e, enchere)}
            sx={{ textTransform: 'none' }}
          >
            PV de vente
          </Button>
          <Tooltip title="Supprimer la vente">
            <IconButton
              size="small"
              color="error"
              aria-label="Supprimer la vente"
              onClick={async (e) => {
                e.stopPropagation();
                if (await confirm('Supprimer cette vente et toutes les données associées ?')) {
                  await deleteEnchere(enchere.id);
                }
              }}
              sx={{ ml: 1 }}
            >
              <DeleteIcon fontSize="small" />
            </IconButton>
          </Tooltip>
        </CardActions>
      </Card>
    );
  };

  const SectionLabel = ({ children }: { children: string }) => (
    <Typography
      variant="overline"
      sx={{ gridColumn: '1 / -1', color: 'text.secondary', fontWeight: 600, letterSpacing: '0.08em', mt: 1 }}
    >
      {children}
    </Typography>
  );

  return (
    <Box className={styles.container}>
      {error && (
        <ErrorAlert
          error={error}
          onRetry={loadEncheres}
          title="Échec du chargement."
        />
      )}

      <PageHeader
        title="Gestion des ventes aux enchères"
        actions={
          <Button
            variant="contained"
            onClick={() => setOpen(true)}
            
            disabled={loading}
          >
            Créer une nouvelle vente aux enchères
          </Button>
        }
      />

      <Box className={styles.auctionGrid}>
        {isLoadingList &&
          [0, 1, 2].map((i) => (
            <Skeleton key={i} variant="rectangular" height={230} animation="wave" sx={{ borderRadius: '12px' }} />
          ))}
        {!isLoadingList && encheres.length === 0 && (
          <EmptyState
            title="Aucune vente pour le moment"
            description="Cliquez sur « Créer une nouvelle vente aux enchères » pour commencer."
            sx={{ gridColumn: '1 / -1' }}
          />
        )}
        {!isLoadingList && upcoming.length > 0 && (
          <>
            <SectionLabel>À venir</SectionLabel>
            {upcoming.map(renderCard)}
          </>
        )}
        {!isLoadingList && past.length > 0 && (
          <>
            <SectionLabel>Ventes passées</SectionLabel>
            {past.map(renderCard)}
          </>
        )}
      </Box>

      {/* Create auction dialog */}
      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        maxWidth="sm"
        fullWidth
        className={dialogStyles.modernDialog}
      >
        <DialogTitle className={dialogStyles.dialogTitle}>
          Créer une nouvelle vente aux enchères
        </DialogTitle>
        <DialogContent className={dialogStyles.dialogContent}>
          <Grid container spacing={3} sx={{ mt: 0.5 }}>
            <Grid sx={{ xs: 12 }}>
              <TextField
                fullWidth
                label="Nom de la vente"
                value={formData.name}
                onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                className={dialogStyles.modernTextField}
                disabled={submitting}
              />
            </Grid>
            <Grid sx={{ xs: 12, sm: 6 }}>
              <DatePicker
                label="Date"
                value={formData.date ? dayjs(formData.date) : null}
                format='DD/MM/YYYY'
                onChange={(newVal) => setFormData({ ...formData, date: newVal ? newVal.toDate() : null })}
                className={dialogStyles.modernTextField}
                disabled={submitting}
              />
            </Grid>
            <Grid sx={{ xs: 12, sm: 6 }}>
              <TextField
                fullWidth
                label="Lieu"
                value={formData.address}
                onChange={(e) => setFormData({ ...formData, address: e.target.value })}
                className={dialogStyles.modernTextField}
                disabled={submitting}
              />
            </Grid>
          </Grid>
        </DialogContent>
        <DialogActions className={dialogStyles.dialogActions}>
          <Button
            onClick={() => setOpen(false)}
            disabled={submitting}
          >
            Annuler
          </Button>
          <Button
            onClick={handleSubmit}
            variant="contained"
            disabled={submitting || !formData.name || !formData.date || !formData.address}
          >
            {submitting ? 'En cours de création...' : 'Créer la vente'}
          </Button>
        </DialogActions>
      </Dialog>

      <ClosingReportDialog
        enchere={reportEnchere}
        open={reportDialogOpen}
        onClose={() => setReportDialogOpen(false)}
      />
    </Box>
  );
};

export default AuctionManagement;
