import { useState, useCallback } from 'react';
import api from '@/lib/api';

export interface AssociatedData {
  type: string;
  count: number;
  label: string;
  description: string;
}

export interface ReferentialCheckResult {
  hasAssociations: boolean;
  associations: AssociatedData[];
  totalCount: number;
  canDelete: boolean;
  warnings: string[];
}

type EntityType = 'student' | 'teacher' | 'parent' | 'staff';

export function useReferentialCheck() {
  const [isChecking, setIsChecking] = useState(false);
  const [checkResult, setCheckResult] = useState<ReferentialCheckResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  const checkAssociations = useCallback(async (entityType: EntityType, entityId: number | string): Promise<ReferentialCheckResult> => {
    setIsChecking(true);
    setError(null);

    try {
      const response = await api.checkAssociations(entityType, entityId);
      
      if (response.success && response.data) {
        const data = response.data as {
          has_associations?: boolean;
          associations?: Array<{ type: string; count: number; label: string; description: string }>;
          total_count?: number;
          can_delete?: boolean;
          warnings?: string[];
        };
        
        const result: ReferentialCheckResult = {
          hasAssociations: data.has_associations || false,
          associations: (data.associations || []).map((a) => ({
            type: a.type,
            count: a.count,
            label: a.label,
            description: a.description,
          })),
          totalCount: data.total_count || 0,
          canDelete: data.can_delete !== false,
          warnings: data.warnings || [],
        };
        setCheckResult(result);
        return result;
      }
      
      // Fallback if API doesn't support association checks yet
      const fallbackResult: ReferentialCheckResult = {
        hasAssociations: false,
        associations: [],
        totalCount: 0,
        canDelete: true,
        warnings: [],
      };
      setCheckResult(fallbackResult);
      return fallbackResult;
    } catch (err: unknown) {
      // If the API endpoint doesn't exist, allow deletion with warning
      console.warn('Association check failed, allowing deletion:', err);
      const fallbackResult: ReferentialCheckResult = {
        hasAssociations: false,
        associations: [],
        totalCount: 0,
        canDelete: true,
        warnings: ['Unable to check for associated data. Please verify manually before deleting.'],
      };
      setCheckResult(fallbackResult);
      return fallbackResult;
    } finally {
      setIsChecking(false);
    }
  }, []);

  const clearResult = useCallback(() => {
    setCheckResult(null);
    setError(null);
  }, []);

  return {
    isChecking,
    checkResult,
    error,
    checkAssociations,
    clearResult,
  };
}

// Helper function to format association warnings for display
export function formatAssociationWarnings(associations: AssociatedData[]): string[] {
  return associations.map(a => `${a.count} ${a.label}${a.count > 1 ? 's' : ''}`);
}

// Helper to generate a summary message
export function generateAssociationSummary(associations: AssociatedData[]): string {
  if (associations.length === 0) return '';
  
  const parts = associations.map(a => `${a.count} ${a.label}${a.count > 1 ? 's' : ''}`);
  
  if (parts.length === 1) return parts[0];
  if (parts.length === 2) return `${parts[0]} and ${parts[1]}`;
  
  const last = parts.pop();
  return `${parts.join(', ')}, and ${last}`;
}
