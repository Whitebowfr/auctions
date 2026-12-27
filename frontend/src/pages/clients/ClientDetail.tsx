import React, { useEffect, useState } from 'react';
import {
  Box,
  Typography,
  Button,
  Card,
  CardContent,
  Grid,
  Divider,
  Chip,
  Paper,
  Tabs,
  Tab,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  TextField
} from '@mui/material';
import { useParams, useNavigate } from 'react-router-dom';
import {
  Email,
  Phone,
  LocationOn,
  EventNote,
  ShoppingBag,
  ArrowBack,
  Edit
} from '@mui/icons-material';
import { useAuction } from '../../context/AuctionContext.tsx';
import Loading from '../../components/common/Loading.tsx';
import EmptyState from '../../components/common/EmptyState.tsx';
import ErrorAlert from '../../components/common/ErrorAlert.tsx';
import PageHeader from '../../components/common/PageHeader.tsx';
import StatCard from '../../components/common/StatCard.tsx';
import tableStyles from '../../components/ModernTable.module.css';
import dialogStyles from '../../components/ModernDialog.module.css';
import styles from './ClientDetail.module.css';
import { formatCurrency, formatAsPhoneNumber, validatePhoneNumber, formatDate } from '../../utils/formatters.ts';
import { apiService } from '../../services/api.ts';
import { ClientSummary } from '../../../../types.ts';

const ClientDetail = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const { clients: globalParticipants, encheres, updateClient, loading } = useAuction();
  const [tabValue, setTabValue] = useState(0);
  const [summary, setSummary] = useState<ClientSummary | null>(null);
  const [summaryError, setSummaryError] = useState<string | null>(null);
  const [editDialogOpen, setEditDialogOpen] = useState(false);
  const [editForm, setEditForm] = useState({
    name: '',
    email: '',
    phone: '',
    address: '',
    notes: ''
  });

  const client = globalParticipants.find(c => c.id === parseInt(id!));

  // Participations and purchases come from the server: the auction list in context
  // carries no participants or lots.
  const loadSummary = () => {
    setSummaryError(null);
    apiService.getClientSummary()
      .then(list => setSummary(list.find(s => s.clientId === parseInt(id!)) ?? null))
      .catch(e => setSummaryError(e instanceof Error ? e.message : String(e)));
  };
  useEffect(() => {
    if (!id) return;
    loadSummary();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  if (!client && loading) {
    return (
      <Box className={styles.container}>
        <Loading message="Chargement de l'acheteur..." />
      </Box>
    );
  }

  if (!client) {
    return (
      <Box className={styles.container}>
        <Typography variant="h5" color="error">
          Acheteur non trouvé.
        </Typography>
        <Button
          startIcon={<ArrowBack />}
          onClick={() => navigate('/clients')}
          sx={{ mt: 2 }}
        >
          Retour au répertoire
        </Button>
      </Box>
    );
  }

  // Auctions this client took part in, joined with the (always loaded) auction list for names/dates
  const participations = (summary?.participations ?? [])
    .map(p => ({
      ...p,
      auction: encheres.find(e => e.id === p.enchereId),
      purchasesCount: (summary?.purchases ?? []).filter(l => l.enchereId === p.enchereId).length
    }))
    .filter(p => p.auction);

  // All purchases made by this client across all encheres
  const clientPurchases = summary?.purchases ?? [];

  // Calculate client statistics
  const totalPurchases = summary?.purchaseCount ?? 0;
  const totalSpent = summary?.totalSpent ?? 0;

  const handleTabChange = (_: any, newValue: number) => {
    setTabValue(newValue);
  };

  const handleViewAuction = (auctionId: number) => {
    navigate(`/auction/${auctionId}?tab=participants`);
  };

  const handleOpenEditDialog = () => {
    setEditForm({
      name: client.name || '',
      email: client.email || '',
      phone: client.phone || '',
      address: client.address || '',
      notes: client.notes || ''
    });
    setEditDialogOpen(true);
  };

  const handleEditFormChange = (field: string, value: string) => {
    if (field === "phone") {
      value = formatAsPhoneNumber(value);
    }
    setEditForm({
      ...editForm,
      [field]: value
    });
  };

  const handleSaveClient = async () => {
    try {
      await updateClient({ ...editForm, id: client.id });
      setEditDialogOpen(false);
    } catch (error) {
      console.error("Failed to update client:", error);
      // You could add error handling UI here
    }
  };

  return (
    <Box className={styles.container}>
      <PageHeader
        backTo="/clients"
        backLabel="Retour au répertoire"
        title={client.name}
        avatar
        actions={
          <Button
            startIcon={<Edit />}
            variant="outlined"
            color="primary"
            onClick={handleOpenEditDialog}
          >
            Modifier
          </Button>
        }
      />

      <Grid container spacing={3}>
        {summaryError && (
          <Grid size={{ xs: 12 }}>
            <ErrorAlert
              error="Les participations et achats de cet acheteur n'ont pas pu être chargés."
              onRetry={loadSummary}
              title="Échec du chargement des statistiques."
            />
          </Grid>
        )}
        <Grid size={{ xs: 12, md: 4, lg: 3 }}>
          <Card className={styles.infoCard}>
            <CardContent>
              <Typography variant="h6" gutterBottom>
                Informations de contact
              </Typography>

              <Box className={styles.contactItem}>
                <Email color="primary" />
                <Typography>{client.email || "Pas d'email renseigné"}</Typography>
              </Box>

              <Box className={styles.contactItem}>
                <Phone color="primary" />
                <Typography>
                  {client.phone ? formatAsPhoneNumber(client.phone) : "Pas de téléphone renseigné"}
                </Typography>
              </Box>

              <Box className={styles.contactItem}>
                <LocationOn color="primary" />
                <Typography>
                  {client.address
                    ? client.address.split('\n').map((line, idx) => (
                      <React.Fragment key={idx}>
                        {line}
                        {idx < client.address!.split('\n').length - 1 && <br />}
                      </React.Fragment>
                    ))
                    : "Pas d'adresse renseignée"}
                </Typography>
              </Box>

              <Divider className={styles.divider} />

              <Typography variant="h6" gutterBottom>
                Statistiques
              </Typography>

              <Box className={styles.statsGrid}>
                <StatCard value={participations.length} label="Ventes participées" />
                <StatCard value={totalPurchases} label="Lots adjugés" />
                <StatCard value={formatCurrency(totalSpent)} label="Total adjudications" />
              </Box>

              {client.notes && (
                <>
                  <Divider className={styles.divider} />
                  <Typography variant="h6" gutterBottom>
                    Notes
                  </Typography>
                  <Typography variant="body2" className={styles.notes}>
                    {client.notes}
                  </Typography>
                </>
              )}
            </CardContent>
          </Card>
        </Grid>

        <Grid size={{ xs: 12, md: 8, lg: 9 }}>
          <Paper className={styles.tabsContainer} sx={{ width: '100%', overflowX: 'auto' }}>
            <Tabs
              value={tabValue}
              onChange={handleTabChange}
              className={styles.tabs}
            >
              <Tab
                icon={<EventNote />}
                label="Participations"
                className={styles.tab}
              />
              <Tab
                icon={<ShoppingBag />}
                label="Achats"
                className={styles.tab}
              />
            </Tabs>

            <Box className={styles.tabContent}>
              {tabValue === 0 && (
                <TableContainer>
                  <Table>
                    <TableHead className={tableStyles.tableHeader}>
                      <TableRow>
                        <TableCell className={tableStyles.tableHeaderCell}>Vente</TableCell>
                        <TableCell className={tableStyles.tableHeaderCell}>Date</TableCell>
                        <TableCell className={tableStyles.tableHeaderCell}>Numéro d'enchérisseur</TableCell>
                        <TableCell className={tableStyles.tableHeaderCell}>Achats</TableCell>
                        <TableCell className={tableStyles.tableHeaderCell}>Actions</TableCell>
                      </TableRow>
                    </TableHead>
                    <TableBody>
                      {participations.length > 0 ? (
                        participations.map(participation => (
                          <TableRow key={participation.enchereId} className={tableStyles.tableRow}>
                            <TableCell className={tableStyles.tableCell}>
                              <Typography variant="subtitle2">{participation.auction!.name}</Typography>
                            </TableCell>
                            <TableCell className={tableStyles.tableCell}>
                              {formatDate(participation.auction!.date)}
                            </TableCell>
                            <TableCell className={tableStyles.tableCell}>
                              <Chip
                                label={`#${participation.localNumber}`}
                                size="small"
                                className={styles.bidderChip}
                              />
                            </TableCell>
                            <TableCell className={tableStyles.tableCell}>
                              <Chip
                                label={participation.purchasesCount}
                                color={participation.purchasesCount > 0 ? "success" : "default"}
                                size="small"
                                className={styles.countChip}
                              />
                            </TableCell>
                            <TableCell className={tableStyles.tableCell}>
                              <Button
                                variant="outlined"
                                size="small"
                                color="primary"
                                onClick={() => handleViewAuction(participation.enchereId)}
                              >
                                Voir la vente
                              </Button>
                            </TableCell>
                          </TableRow>
                        ))
                      ) : (
                        <TableRow>
                          <TableCell colSpan={5}>
                            <EmptyState compact title="Ce client n'a participé à aucune vente" />
                          </TableCell>
                        </TableRow>
                      )}
                    </TableBody>
                  </Table>
                </TableContainer>
              )}

              {tabValue === 1 && (
                <TableContainer>
                  <Table>
                    <TableHead className={tableStyles.tableHeader}>
                      <TableRow>
                        <TableCell className={tableStyles.tableHeaderCell}>Vente</TableCell>
                        <TableCell className={tableStyles.tableHeaderCell}>Lot</TableCell>
                        <TableCell className={tableStyles.tableHeaderCell} align="right">Prix de départ</TableCell>
                        <TableCell className={tableStyles.tableHeaderCell} align="right">Prix final</TableCell>
                        <TableCell className={tableStyles.tableHeaderCell}>Date</TableCell>
                      </TableRow>
                    </TableHead>
                    <TableBody>
                      {clientPurchases.length > 0 ? (
                        clientPurchases.map(purchase => (
                          <TableRow key={purchase.id} className={tableStyles.tableRow}>
                            <TableCell className={tableStyles.tableCell}>
                              <Typography
                                variant="subtitle2"
                                role="link"
                                tabIndex={0}
                                sx={{ cursor: 'pointer', color: 'primary.main', '&:focus-visible': { outline: '2px solid', outlineColor: 'primary.main', outlineOffset: '2px', borderRadius: '4px' } }}
                                onClick={() => handleViewAuction(purchase.enchereId)}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter' || e.key === ' ') {
                                    e.preventDefault();
                                    handleViewAuction(purchase.enchereId);
                                  }
                                }}
                              >
                                {encheres.find(val => val.id === purchase.enchereId)?.name}
                              </Typography>
                            </TableCell>
                            <TableCell className={tableStyles.tableCell}>
                              <Typography variant="body2">{purchase.name || purchase.id}</Typography>
                            </TableCell>
                            <TableCell className={tableStyles.tableCell} align="right">
                              {formatCurrency(purchase.startingPrice)}
                            </TableCell>
                            <TableCell className={tableStyles.tableCell} align="right">
                              <Typography className={styles.finalPrice}>
                                {formatCurrency(purchase.finalPrice)}
                              </Typography>
                            </TableCell>
                            <TableCell className={tableStyles.tableCell}>
                              {formatDate(encheres.find(val => val.id === purchase.enchereId)?.date)}
                            </TableCell>
                          </TableRow>
                        ))
                      ) : (
                        <TableRow>
                          <TableCell colSpan={5}>
                            <EmptyState compact title="Ce client n'a effectué aucun achat" />
                          </TableCell>
                        </TableRow>
                      )}
                    </TableBody>
                  </Table>
                </TableContainer>
              )}
            </Box>
          </Paper>
        </Grid>
      </Grid>

      {/* Edit Client Dialog */}
      <Dialog
        open={editDialogOpen}
        onClose={() => setEditDialogOpen(false)}
        maxWidth="md"
        fullWidth
        className={dialogStyles.modernDialog}
      >
        <DialogTitle className={dialogStyles.dialogTitle}>
          Modifier les informations de l'acheteur
        </DialogTitle>
        <DialogContent className={dialogStyles.dialogContent}>
          <Grid container spacing={3} sx={{ mt: 0.5 }}>
            <Grid sx={{ xs: 12 }}>
              <TextField
                fullWidth
                label="Nom"
                value={editForm.name}
                onChange={(e) => handleEditFormChange('name', e.target.value)}
                className={dialogStyles.modernTextField}
                required
              />
            </Grid>
            <Grid sx={{ xs: 12, sm: 6 }}>
              <TextField
                fullWidth
                label="Email"
                type="email"
                value={editForm.email}
                onChange={(e) => handleEditFormChange('email', e.target.value)}
                className={dialogStyles.modernTextField}
              />
            </Grid>
            <Grid sx={{ xs: 12, sm: 6 }}>
              <TextField
                fullWidth
                label="Téléphone"
                value={editForm.phone}
                onChange={(e) => handleEditFormChange('phone', e.target.value)}
                className={dialogStyles.modernTextField}
                error={validatePhoneNumber(editForm.phone) !== ""}
                helperText={validatePhoneNumber(editForm.phone)}
              />
            </Grid>
            <Grid sx={{ xs: 12 }}>
              <TextField
                fullWidth
                label="Adresse"
                multiline
                minRows={2}
                maxRows={4}
                value={editForm.address}
                onChange={(e) => handleEditFormChange('address', e.target.value)}
                className={dialogStyles.modernTextField}
              />
            </Grid>
            <Grid sx={{ xs: 12 }}>
              <TextField
                fullWidth
                label="Notes"
                multiline
                rows={4}
                value={editForm.notes}
                onChange={(e) => handleEditFormChange('notes', e.target.value)}
                className={dialogStyles.modernTextField}
              />
            </Grid>
          </Grid>
        </DialogContent>
        <DialogActions className={dialogStyles.dialogActions}>
          <Button
            onClick={() => setEditDialogOpen(false)}
          >
            Annuler
          </Button>
          <Button
            onClick={handleSaveClient}
            variant="contained"
            disabled={!editForm.name}
          >
            Enregistrer les modifications
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
};

export default ClientDetail;
