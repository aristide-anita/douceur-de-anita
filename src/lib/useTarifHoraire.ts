import { useQuery } from '@tanstack/react-query'
import { supabase } from './supabase'
import { TARIF_HORAIRE_VISE, tarifValide } from './rentabilite'

/** Clé du réglage dans la table app_settings. */
export const CLE_TARIF_HORAIRE = 'tarif_horaire'

/**
 * Tarif horaire réglé dans l'application (CHF/h) : ce qu'une heure de travail
 * doit rapporter. Sert au coût de revient, au prix conseillé et aux feux.
 * Tant que rien n'est enregistré, c'est le tarif par défaut.
 */
export function useTarifHoraire(): { tarif: number; isLoading: boolean } {
  const { data, isLoading } = useQuery<number>({
    queryKey: ['tarif-horaire'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('app_settings')
        .select('valeur')
        .eq('cle', CLE_TARIF_HORAIRE)
        .maybeSingle()
      if (error) throw error
      return tarifValide(data?.valeur)
    },
    staleTime: 5 * 60_000,
  })
  return { tarif: data ?? TARIF_HORAIRE_VISE, isLoading }
}
