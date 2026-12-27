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
  Typography
} from '@mui/material';
import { DatePicker } from '@mui/x-date-pickers/DatePicker';
import dayjs from 'dayjs';
import { Packer } from 'docx';
import { useState, type MouseEvent } from 'react';
import { Enchere } from '../../../../types.ts';
import { useNavigate } from 'react-router-dom';
import ErrorAlert from '../../components/common/ErrorAlert.tsx';
import EmptyState from '../../components/common/EmptyState.tsx';
import PageHeader from '../../components/common/PageHeader.tsx';
import cardStyles from '../../components/ModernCard.module.css';
import dialogStyles from '../../components/ModernDialog.module.css';
import { useAuction, buildSalesFromBundles } from '../../context/AuctionContext.tsx';
import { apiService } from '../../services/api.ts';
import { formatDate } from '../../utils/formatters.ts';
import { downloadDocx, generateClosingReport } from '../../utils/pdfUtils.ts';
import { getAuctionTimeStatus } from '../../utils/utils.ts';
import styles from './AuctionManagement.module.css';

const AuctionManagement = () => {
  const navigate = useNavigate();
  const { encheres, addEnchere, deleteEnchere, loading, error, loadEncheres } = useAuction();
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

  // ── Closing report dialog state ───────────────────────────────────────────
  const [reportDialogOpen, setReportDialogOpen] = useState(false);
  const [reportEnchere, setReportEnchere] = useState<(Enchere & { sales?: any[] }) | null>(null);
  const [reportOptions, setReportOptions] = useState({
    bodyText: '',
    address: '',
    auctioneerName: 'Me R. GRANIER ou Me L. DAVID, Commissaire de Justice Associé(e) à la SCP R. GRANIER - L. DAVID, près le Tribunal Judiciaire d\'AGEN, demeurant 66 rue de la République 47200 MARMANDE',
    clientName: '',
    agissantEnVertu: `D'un jugement rendu par le Tribunal de commerce d'AGEN en date du 18.09.2024, nous commetant aux fins de procéder à la vente aux enchères publiques de l'actif de la société ci-dessous.`
  });

  const handleOpenReport = (e: MouseEvent, enchere: Enchere & { sales?: any[] }) => {
    e.stopPropagation();
    setReportEnchere(enchere);
    setReportOptions(prev => ({
      bodyText: '',
      address: enchere.address || '',
      auctioneerName: prev.auctioneerName || '',
      clientName: prev.clientName || '',
      agissantEnVertu: prev.agissantEnVertu || ""
    }));
    setReportDialogOpen(true);
  };

  const handleGenerateReport = async () => {
    if (!reportEnchere) return;
    try {
      // The list endpoint carries no lots/participants: always rebuild from the server
      const [enchere, participants] = await Promise.all([
        apiService.getAuction(reportEnchere.id),
        apiService.getParticipants(reportEnchere.id)
      ]);
      // Enrich sales with bundle info
      const sales = buildSalesFromBundles(enchere.bundles || []).map(lot => ({
        bundleId: lot.id,
        bundleName: lot.name || `Lot #${lot.id}`,
        participantId: lot.soldToId,
        participantName: participants.find(p => p.client?.id === lot.soldToId)?.client?.name || 'Inconnu',
        finalPrice: lot.finalPrice
      }));
      const enriched = sales.map((s: any) => ({
        ...s,
        bundle: (enchere.bundles || []).find(b => b.id === s.bundleId) || null
      }));
      const doc = generateClosingReport({ ...enchere, participants }, enriched, reportOptions);
      const filename = `pv-vente-${reportEnchere.name.replace(/\s+/g, '-').toLowerCase()}.docx`;
      const blob = await Packer.toBlob(doc);
      downloadDocx(blob, filename);
      setReportDialogOpen(false);
    } catch (e) {
      console.error('Failed to generate report:', e);
      window.alert('Échec de la génération du PV. Voir la console pour détails.');
    }
  };
  // ─────────────────────────────────────────────────────────────────────────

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
            className={styles.createButton}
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
        {encheres.map((enchere) => {
          const timeStatus = getAuctionTimeStatus(enchere);
          return (
            <Card
              key={enchere.id}
              className={cardStyles.modernCard}
              sx={{
                borderTop: 4,
                borderColor: timeStatus.color === 'default' ? '#e2e8f0' : `${timeStatus.color}.main`,
              }}
            >
              <CardContent className={cardStyles.cardContent}>
                <Typography variant="h6" className={cardStyles.cardTitle}>
                  {enchere.name}
                </Typography>

                <Typography variant="body2" sx={{ color: '#64748b', mb: 1, display: 'flex', alignItems: 'center', gap: 1 }}>
                  <EventIcon fontSize="small" /> {formatDate(enchere.date)}
                </Typography>
                <Typography variant="body2" sx={{ color: '#64748b', mb: 2, display: 'flex', alignItems: 'center', gap: 1 }}>
                  <PlaceIcon fontSize="small" /> {enchere.address}
                </Typography>

                <Box className={cardStyles.chipContainer}>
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
                </Box>

                <Chip
                  label={`${timeStatus.icon} ${timeStatus.label}`}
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
                  className={styles.viewButton}
                  variant="outlined"
                >
                  Voir le détail →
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
                <IconButton
                  size="small"
                  color="error"
                  onClick={async (e) => {
                    e.stopPropagation();
                    if (window.confirm('Supprimer cette vente et toutes les données associées ?')) {
                      await deleteEnchere(enchere.id);
                    }
                  }}
                  sx={{ ml: 1 }}
                >
                  <DeleteIcon fontSize="small" />
                </IconButton>
              </CardActions>
            </Card>
          );
        })}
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
            className={dialogStyles.secondaryButton}
            disabled={submitting}
          >
            Annuler
          </Button>
          <Button
            onClick={handleSubmit}
            variant="contained"
            className={dialogStyles.primaryButton}
            disabled={submitting || !formData.name || !formData.date || !formData.address}
          >
            {submitting ? 'En cours de création...' : 'Créer la vente'}
          </Button>
        </DialogActions>
      </Dialog>

      {/* Closing report customization dialog */}
      <Dialog
        open={reportDialogOpen}
        onClose={() => setReportDialogOpen(false)}
        maxWidth="md"
        fullWidth
        className={dialogStyles.modernDialog}
      >
        <DialogTitle className={dialogStyles.dialogTitle}>
          PV de vente — {reportEnchere?.name}
        </DialogTitle>
        <DialogContent className={dialogStyles.dialogContent}>
          <Grid container spacing={3} sx={{ mt: 0.5 }}>
            <Grid size={{ xs: 12 }}>
              <TextField
                fullWidth
                multiline
                rows={4}
                label="Nom & coordonnées du commissaire-priseur (colonne gauche)"
                value={reportOptions.auctioneerName}
                onChange={(e) =>
                  setReportOptions(prev => ({ ...prev, auctioneerName: e.target.value }))
                }
                className={dialogStyles.modernTextField}
                placeholder={"S.C.P R. GRANIER - L. DAVID\nCommissaires de Justice associés\n66, rue de la République\nTél : 05 53 64 12 59"}
              />
            </Grid>
            <Grid size={{ xs: 12 }}>
              <TextField
                fullWidth
                multiline
                rows={2}
                label="À la demande de (client)"
                value={reportOptions.clientName}
                onChange={(e) =>
                  setReportOptions(prev => ({ ...prev, clientName: e.target.value }))
                }
                className={dialogStyles.modernTextField}
                placeholder="M. / Mme ..., demeurant ..."
              />
            </Grid>
            <Grid size={{ xs: 12 }}>
              <TextField
                fullWidth
                multiline
                rows={3}
                label="Agissant en vertu de"
                value={reportOptions.agissantEnVertu}
                onChange={(e) =>
                  setReportOptions(prev => ({ ...prev, agissantEnVertu: e.target.value }))
                }
                className={dialogStyles.modernTextField}
                placeholder="D'un jugement rendu par le Tribunal de ... en date du ..."
              />
            </Grid>
            <Grid size={{ xs: 12 }}>
              <TextField
                fullWidth
                multiline
                rows={3}
                label="Adresse de la vente"
                value={reportOptions.address}
                onChange={(e) =>
                  setReportOptions(prev => ({ ...prev, address: e.target.value }))
                }
                className={dialogStyles.modernTextField}
                placeholder="Adresse du lieu de la vente..."
              />
            </Grid>
          </Grid>
        </DialogContent>
        <DialogActions className={dialogStyles.dialogActions}>
          <Button
            onClick={() => setReportDialogOpen(false)}
            className={dialogStyles.secondaryButton}
          >
            Annuler
          </Button>
          <Button
            onClick={handleGenerateReport}
            variant="contained"
            startIcon={<PictureAsPdfIcon />}
            className={dialogStyles.primaryButton}
          >
            Générer le PDF
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
};

export default AuctionManagement;
