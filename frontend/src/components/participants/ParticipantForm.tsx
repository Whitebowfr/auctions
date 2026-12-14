import {
  Autocomplete,
  TextField,
  Box,
  Grid,
  Alert,
  Typography
} from '@mui/material';
import styles from './ParticipantForm.module.css';
import dialogStyles from '../ModernDialog.module.css';
import { useState, useEffect } from 'react';
import type { ChangeEvent, KeyboardEvent, SyntheticEvent } from 'react';

/**
 * Canonical shape (used by AuctionDetail): client fields nested under `client`,
 * bidder number under `localNumber`. The flat fields are legacy — only the
 * (currently unrouted) ParticipantManagement page still passes them.
 */
type ParticipantFormShape = {
  client?: { name?: string; email?: string; phone?: string; address?: string; notes?: string };
  localNumber?: number;
  name?: string;
  email?: string;
  phone?: string;
  address?: string;
  notes?: string;
};

type ParticipantFormProps = {
  participantForm: ParticipantFormShape;
  handleFormChange: (field: string, value: any) => void;
  selectedParticipant?: { id?: number } | null;
  isNewParticipant?: boolean;
  // freeSolo Autocomplete: options may be clients or synthetic "add" entries
  availableParticipants: any[];
  handleParticipantSelect: (event: SyntheticEvent, value: any) => void;
  auctionParticipants?: Array<{ id?: number; localNumber?: number }>;
  onEnter?: (event?: KeyboardEvent) => void;
};

const ParticipantForm = ({
  participantForm,
  handleFormChange,
  selectedParticipant,
  isNewParticipant,
  availableParticipants,
  handleParticipantSelect,
  auctionParticipants = [],
  onEnter
}: ParticipantFormProps) => {
  const [nextAvailableNumber, setNextAvailableNumber] = useState(1);
  const [bidderNumberError, setBidderNumberError] = useState('');

  // Support both the nested (canonical) and legacy flat form shapes
  const formClient = participantForm.client ?? participantForm;

  // Find next available bidder number
  useEffect(() => {
    // Get all used bidder numbers
    const usedNumbers = auctionParticipants
      .map(p => p.localNumber)
      .filter((n): n is number => typeof n === 'number' && !isNaN(n));

    // Find next available number
    let nextNumber = 1;
    while (usedNumbers.includes(nextNumber)) {
      nextNumber++;
    }

    setNextAvailableNumber(nextNumber);

    // Set default bidder number if none is set yet (-1 = unset)
    if (!participantForm.localNumber || participantForm.localNumber < 1) {
      handleFormChange('localNumber', String(nextNumber));
    }
  }, [auctionParticipants, participantForm.localNumber, handleFormChange]);

  // Validate bidder number
  const validateBidderNumber = (value: string) => {
    if (!value) return 'Le numéro d\'enchérisseur est requis';

    const usedNumbers = auctionParticipants
      .filter(p => p.id !== selectedParticipant?.id) // Exclude current participant
      .map(p => p.localNumber)
      .filter((n): n is number => typeof n === 'number');

    if (usedNumbers.includes(Number(value))) {
      return 'Ce numéro est déjà utilisé';
    }

    return '';
  };

  // Handle bidder number change
  const handleBidderNumberChange = (e: ChangeEvent<HTMLInputElement>) => {
    const value = e.target.value;
    const error = validateBidderNumber(value);
    setBidderNumberError(error);
    handleFormChange('localNumber', value);
  };

  return (
    <Box className={styles.formContainer}>
      <Autocomplete
        value={formClient.name || null}
        onChange={handleParticipantSelect}
        options={availableParticipants}
        getOptionLabel={(option) =>
          typeof option === 'string' ? option : option.name || ''
        }
        filterOptions={(options, params) => {
          // First, filter the existing options based on input
          const { inputValue } = params;
          const filtered = options.filter(option =>
            option.name.toLowerCase().includes(inputValue.toLowerCase()) ||
            (option.email && option.email.toLowerCase().includes(inputValue.toLowerCase()))
          );

          // Add "create new" option if input doesn't match any existing option
          const inputValueExists = options.some(option =>
            option.name.toLowerCase() === inputValue.toLowerCase()
          );

          if (inputValue !== '' && !inputValueExists) {
            filtered.push({
              inputValue: inputValue,
              name: `Ajouter "${inputValue}"`,
              isAddOption: true
            });
          }

          return filtered;
        }}
        selectOnFocus
        clearOnBlur
        handleHomeEndKeys
        renderOption={(props, option) => {
          const { key, ...rest } = props;
          return (
            <li key={key} {...rest}>
              {option.isAddOption ? (
                <strong>{option.name}</strong>
              ) : (
                <>
                  {option.name}
                  {option.email && (
                    <span style={{ color: '#666', marginLeft: 8 }}>
                      ({option.email})
                    </span>
                  )}
                </>
              )}
            </li>
          );
        }}
        freeSolo
        renderInput={(params) => (
          <TextField
            {...params}
            label="Chercher ou ajouter un participant"
            className={dialogStyles.modernTextField}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && typeof onEnter === 'function') {
                onEnter(e);
              }
            }}
          />
        )}
      />

      <Grid container spacing={2} sx={{ mt: 1 }}>
        {/* Simple number input with default value */}
        <Grid size={{ xs: 12, sm: 6 }} >
          <TextField
            fullWidth
            label="Numéro d'enchérisseur"
            type="number"
            value={participantForm.localNumber && participantForm.localNumber > 0 ? String(participantForm.localNumber) : ''}
            onChange={handleBidderNumberChange}
            className={dialogStyles.modernTextField}
            error={!!bidderNumberError}
            helperText={bidderNumberError || `Prochain numéro disponible: ${nextAvailableNumber}`}
            InputProps={{
              inputProps: { min: 1 }
            }}
          />
        </Grid>

        <Grid size={{ xs: 12, sm: 6 }}>
          <TextField
            fullWidth
            label="Email"
            type="email"
            value={formClient.email}
            onChange={(e) => handleFormChange('email', e.target.value)}
            className={dialogStyles.modernTextField}
            required={isNewParticipant}
          />
        </Grid>
        <Grid size={{ xs: 12, sm: 6 }}>
          <TextField
            fullWidth
            label="Téléphone"
            type='phone'
            placeholder='06 00 00 00 00'
            value={formClient.phone}
            onChange={(e) => handleFormChange('phone', e.target.value)}
            className={dialogStyles.modernTextField}
          />
        </Grid>
        <Grid size={{ xs: 12, sm: 6 }} >
          <TextField
            fullWidth
            label="Adresse"
            multiline
            minRows={2}
            maxRows={4}
            value={formClient.address}
            onChange={(e) => handleFormChange('address', e.target.value)}
            className={dialogStyles.modernTextField}
          />
        </Grid>
        <Grid size={{ xs: 12, sm: 6 }} >
          <TextField
            fullWidth
            multiline
            rows={2}
            label="Notes (optionnel)"
            value={formClient.notes}
            onChange={(e) => handleFormChange('notes', e.target.value)}
            className={dialogStyles.modernTextField}
          />
        </Grid>
      </Grid>

      {
        selectedParticipant && (
          <Alert severity="success" sx={{ mt: 2 }}>
            <Typography variant="body2">
              <strong>Ancien participant:</strong> Cette personne a déjà fait partie d'une ancienne vente.
            </Typography>
          </Alert>
        )
      }
    </Box >
  );
};

export default ParticipantForm;
