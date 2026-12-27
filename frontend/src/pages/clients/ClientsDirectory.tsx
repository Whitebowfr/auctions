import { useEffect, useState } from 'react';
import {
  Box,
  Typography,
  TextField,
  InputAdornment,
  Card,
  CardContent,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Paper,
  Button,
  Chip,
  Avatar,
  Pagination,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Skeleton
} from '@mui/material';
import { useNavigate } from 'react-router-dom';
import { Search, Email, Phone, Add as AddIcon, Delete as DeleteIcon } from '@mui/icons-material';
import { useAuction } from '../../context/AuctionContext.tsx';
import BulkImportForm from '../../components/participants/BulkImportForm.tsx';
import EmptyState from '../../components/common/EmptyState.tsx';
import ErrorAlert from '../../components/common/ErrorAlert.tsx';
import PageHeader from '../../components/common/PageHeader.tsx';
import StatCard from '../../components/common/StatCard.tsx';
import dialogStyles from '../../components/ModernDialog.module.css';
import tableStyles from '../../components/ModernTable.module.css';
import styles from './ClientsDirectory.module.css';
import { formatAsPhoneNumber } from '../../utils/formatters.ts';
import { processBulkImport } from '../../utils/participantUtils.ts';
import { apiService } from '../../services/api.ts';
import { Client, ClientSummary } from '../../../../types.ts';

const ClientsDirectory = () => {
  const navigate = useNavigate();
  const { clients: globalParticipants, addOrUpdateClient, deleteClient, loading } = useAuction();
  const [searchTerm, setSearchTerm] = useState('');
  const [page, setPage] = useState(1);
  const rowsPerPage = 10;
  const [summaries, setSummaries] = useState<ClientSummary[]>([]);
  const [summariesError, setSummariesError] = useState<string | null>(null);
  const [importDialogOpen, setImportDialogOpen] = useState(false);
  const [bulkText, setBulkText] = useState('');
  const [addDialogOpen, setAddDialogOpen] = useState(false);
  const [newClientForm, setNewClientForm] = useState({
    name: '',
    email: '',
    phone: '',
    address: ''
  });

  // Participation/purchase stats come from the server: the auction list in context
  // carries no participants or lots.
  const loadSummaries = () => {
    setSummariesError(null);
    apiService.getClientSummary()
      .then(setSummaries)
      .catch(e => setSummariesError(e instanceof Error ? e.message : String(e)));
  };
  useEffect(() => { loadSummaries(); }, []);

  // Filter clients based on search term
  const filteredClients = globalParticipants.filter(client =>
    client.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
    client.email?.toLowerCase().includes(searchTerm.toLowerCase()) ||
    (client.phone && client.phone.includes(searchTerm))
  );

  // Attach server-computed participation statistics
  const clientStats = filteredClients.map(client => {
    const summary = summaries.find(s => s.clientId === client.id);
    return {
      ...client,
      participationCount: summary?.participationCount ?? 0,
      purchaseCount: summary?.purchaseCount ?? 0,
      totalSpent: summary?.totalSpent ?? 0
    };
  });

  // Pagination
  const paginatedClients = clientStats.slice(
    (page - 1) * rowsPerPage,
    page * rowsPerPage
  );

  const handleChangePage = (_: any, newPage: number) => {
    setPage(newPage);
  };

  const handleViewClient = (client: Client) => {
    navigate(`/clients/${client.id}`);
  };

  const handleNewClientChange = (field: string, value: string) => {
    setNewClientForm(prev => ({ ...prev, [field]: value }));
  };

  const handleCreateClient = async () => {
    if (!newClientForm.name?.trim()) return;
    try {
      // Normalize optional fields so empty email never causes issues
      const payload = {
        ...newClientForm,
        email: newClientForm.email?.trim() || '',
        phone: newClientForm.phone?.trim() || '',
        address: newClientForm.address?.trim() || ''
      };

      await addOrUpdateClient(payload);
      setNewClientForm({ name: '', email: '', phone: '', address: '' });
      setAddDialogOpen(false);
      loadSummaries();
    } catch (e) {
      // error handled in context
    }
  };

  const handleBulkImport = async () => {
    const rows = bulkText.split('\n').map(l => l.trim()).filter(Boolean);
    if (rows.length === 0) return;
    // processBulkImport falls back to synthetic names; keep only rows that start with a real name
    const parsed = processBulkImport(rows.join('\n'))
      .filter((_, i) => rows[i].split(';')[0].trim() !== '');
    let failed = 0;
    for (const p of parsed) {
      try {
        await addOrUpdateClient({
          name: p.client.name,
          email: p.client.email,
          phone: p.client.phone,
          address: p.client.address
        });
      } catch {
        // error already recorded in context; keep importing the remaining lines
        failed++;
      }
    }
    if (failed > 0) {
      window.alert(`${parsed.length - failed} acheteur(s) importé(s), ${failed} en échec (nom déjà utilisé ?). Le texte reste dans la zone.`);
    } else {
      setBulkText('');
      setImportDialogOpen(false);
    }
    loadSummaries();
  };

  const handleDeleteClient = async (client: Client) => {
    if (!window.confirm(`Supprimer l'acheteur "${client.name}" ?`)) return;
    try {
      await deleteClient(client.id);
      loadSummaries();
    } catch (e) {
      // error handled in context
    }
  };

  return (
    <Box className={styles.container}>
      {summariesError && (
        <ErrorAlert
          error="Les statistiques des acheteurs n'ont pas pu être chargées. Les compteurs affichés (participations, achats, total) sont donc faux."
          onRetry={loadSummaries}
          title="Échec du chargement des statistiques."
        />
      )}
      <PageHeader
        title="Répertoire des acheteurs"
        actions={
          <>
            <TextField
              placeholder="Rechercher un acheteur..."
              variant="outlined"
              className={styles.searchField}
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              slotProps={{
                input: {
                  startAdornment: (
                    <InputAdornment position="start">
                      <Search />
                    </InputAdornment>
                  )
                }
              }}
            />
            <Button
              variant="outlined"
              color="primary"
              size="small"
              onClick={() => setImportDialogOpen(true)}
            >
              Import CSV
            </Button>
            <Button
              variant="contained"
              color="primary"
              size="small"
              startIcon={<AddIcon />}
              onClick={() => setAddDialogOpen(true)}
            >
              Nouvel acheteur
            </Button>
          </>
        }
      />

      <Card className={styles.statsCard}>
        <CardContent>
          <Typography variant="h6" gutterBottom>
            Vue d'ensemble des acheteurs
          </Typography>
          <Box className={styles.statsContainer}>
            <StatCard value={globalParticipants.length} label="Acheteurs au total" />
            <StatCard
              value={summaries.reduce((sum, s) => sum + s.participationCount, 0)}
              label="Participations"
            />
            <StatCard
              value={summaries.reduce((sum, s) => sum + s.purchaseCount, 0)}
              label="Lots adjugés"
            />
          </Box>
        </CardContent>
      </Card>

      <TableContainer component={Paper} className={tableStyles.tableContainer} sx={{ maxWidth: '100%' }}>
        <Table>
          <TableHead className={tableStyles.tableHeader}>
            <TableRow>
              <TableCell className={tableStyles.tableHeaderCell}>Acheteur</TableCell>
              <TableCell className={tableStyles.tableHeaderCell}>Contact</TableCell>
              <TableCell className={tableStyles.tableHeaderCell}>Participations</TableCell>
              <TableCell className={tableStyles.tableHeaderCell}>Lots adjugés</TableCell>
              <TableCell className={tableStyles.tableHeaderCell} align="right">Total adjudications</TableCell>
              <TableCell className={tableStyles.tableHeaderCell}>Actions</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {paginatedClients.map((client) => (
              <TableRow key={client.id} className={tableStyles.tableRow}>
                <TableCell className={tableStyles.tableCell}>
                  <Box className={styles.clientCell}>
                    <Avatar className={styles.clientAvatar}>
                      {client.name.charAt(0).toUpperCase()}
                    </Avatar>
                    <Box>
                      <Typography variant="subtitle1" className={styles.clientName}>
                        {client.name}
                      </Typography>
                      {client.address && (
                        <Typography variant="body2" color="textSecondary">
                          {client.address}
                        </Typography>
                      )}
                    </Box>
                  </Box>
                </TableCell>

                <TableCell className={tableStyles.tableCell}>
                  <Box className={styles.contactInfo}>
                    {/* email can be empty or undefined; render placeholder */}
                    <Box className={styles.contactItem}>
                      <Email fontSize="small" color="action" />
                      <Typography component="span" variant="body2">
                        {client.email || "—"}
                      </Typography>
                    </Box>
                    <Box className={styles.contactItem}>
                      <Phone fontSize="small" color="action" />
                      <Typography component="span" variant="body2">
                        {client.phone ? formatAsPhoneNumber(client.phone) : "—"}
                      </Typography>
                    </Box>
                  </Box>
                </TableCell>

                <TableCell className={tableStyles.tableCell}>
                  <Chip
                    label={client.participationCount}
                    color={client.participationCount > 0 ? "primary" : "default"}
                    size="small"
                    className={styles.countChip}
                  />
                </TableCell>

                <TableCell className={tableStyles.tableCell}>
                  <Chip
                    label={client.purchaseCount}
                    color={client.purchaseCount > 0 ? "success" : "default"}
                    size="small"
                    className={styles.countChip}
                  />
                </TableCell>

                <TableCell className={tableStyles.tableCell} align="right">
                  <Typography variant="body2" className={styles.moneyText}>
                    {new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR' })
                      .format(client.totalSpent)}
                  </Typography>
                </TableCell>

                <TableCell className={tableStyles.tableCell}>
                  <Box sx={{ display: 'flex', gap: 1 }}>
                    <Button
                      variant="outlined"
                      size="small"
                      onClick={() => handleViewClient(client)}
                      className={styles.viewButton}
                    >
                      Voir le profil
                    </Button>
                    <Button
                      variant="outlined"
                      size="small"
                      color="error"
                      startIcon={<DeleteIcon />}
                      onClick={() => handleDeleteClient(client)}
                    >
                      Supprimer
                    </Button>
                  </Box>
                </TableCell>
              </TableRow>
            ))}

            {loading && globalParticipants.length === 0 &&
              [0, 1, 2, 3, 4].map((i) => (
                <TableRow key={i}>
                  <TableCell colSpan={6}>
                    <Skeleton animation="wave" />
                  </TableCell>
                </TableRow>
              ))}

            {paginatedClients.length === 0 && (
              <TableRow>
                <TableCell colSpan={6}>
                  <EmptyState
                    compact
                    title={searchTerm ? "Aucun client correspondant à votre recherche" : "Aucun client trouvé"}
                  />
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </TableContainer>

      <Box className={styles.paginationContainer}>
        <Pagination
          count={Math.ceil(filteredClients.length / rowsPerPage)}
          page={page}
          onChange={handleChangePage}
          color="primary"
          className={styles.pagination}
        />
      </Box>

      {/* Import CSV dialog for bulk adding buyers */}
      <Dialog
        open={importDialogOpen}
        onClose={() => setImportDialogOpen(false)}
        maxWidth="md"
        fullWidth
        className={dialogStyles.modernDialog}
      >
        <DialogTitle className={dialogStyles.dialogTitle}>Import CSV des acheteurs</DialogTitle>
        <DialogContent className={dialogStyles.dialogContent}>
          <BulkImportForm bulkText={bulkText} setBulkText={setBulkText} />
        </DialogContent>
        <DialogActions className={dialogStyles.dialogActions}>
          <Button onClick={() => setImportDialogOpen(false)} className={dialogStyles.secondaryButton}>Annuler</Button>
          <Button
            variant="contained"
            className={dialogStyles.primaryButton}
            disabled={!bulkText.trim()}
            onClick={handleBulkImport}
          >
            Importer
          </Button>
        </DialogActions>
      </Dialog>

      {/* Add new client dialog */}
      <Dialog
        open={addDialogOpen}
        onClose={() => setAddDialogOpen(false)}
        maxWidth="sm"
        fullWidth
        className={dialogStyles.modernDialog}
      >
        <DialogTitle className={dialogStyles.dialogTitle}>Nouvel acheteur</DialogTitle>
        <DialogContent className={dialogStyles.dialogContent}>
          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2, mt: 1 }}>
            <TextField
              label="Nom"
              fullWidth
              required
              value={newClientForm.name}
              onChange={(e) => handleNewClientChange('name', e.target.value)}
              className={dialogStyles.modernTextField}
            />
            <TextField
              label="Email"
              fullWidth
              type="email"
              value={newClientForm.email}
              onChange={(e) => handleNewClientChange('email', e.target.value)}
              className={dialogStyles.modernTextField}
            />
            <TextField
              label="Téléphone"
              fullWidth
              value={newClientForm.phone}
              onChange={(e) => handleNewClientChange('phone', e.target.value)}
              className={dialogStyles.modernTextField}
            />
            <TextField
              label="Adresse"
              fullWidth
              multiline
              minRows={2}
              maxRows={4}
              value={newClientForm.address}
              onChange={(e) => handleNewClientChange('address', e.target.value)}
              className={dialogStyles.modernTextField}
            />
          </Box>
        </DialogContent>
        <DialogActions className={dialogStyles.dialogActions}>
          <Button onClick={() => setAddDialogOpen(false)} className={dialogStyles.secondaryButton}>Annuler</Button>
          <Button
            variant="contained"
            className={dialogStyles.primaryButton}
            onClick={handleCreateClient}
            disabled={!newClientForm.name.trim()}
          >
            Enregistrer
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
};

export default ClientsDirectory;
