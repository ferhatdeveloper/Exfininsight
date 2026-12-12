import { useState } from 'react';
import { Card } from '@/app/components/ui/card';
import { Button } from '@/app/components/ui/button';
import { Input } from '@/app/components/ui/input';
import { Label } from '@/app/components/ui/label';
import { Textarea } from '@/app/components/ui/textarea';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/app/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/app/components/ui/select';
import { Badge } from '@/app/components/ui/badge';
import { ScrollArea } from '@/app/components/ui/scroll-area';
import { Calculator, Plus, Edit, Trash2, Check, X } from 'lucide-react';
import { toast } from 'sonner';

export interface CalculatedField {
  id: string;
  name: string;
  description?: string;
  expression: string;
  dataType: 'number' | 'string' | 'date' | 'boolean';
  category: string;
  dependencies: string[];
  createdAt: Date;
  updatedAt: Date;
}

interface CalculatedFieldsProps {
  datasetId: string;
  availableFields: string[];
}

const COMMON_FUNCTIONS = [
  { name: 'SUM', description: 'Sum of values', example: 'SUM([field])' },
  { name: 'AVG', description: 'Average', example: 'AVG([field])' },
  { name: 'COUNT', description: 'Count records', example: 'COUNT([field])' },
  { name: 'MAX', description: 'Maximum value', example: 'MAX([field])' },
  { name: 'MIN', description: 'Minimum value', example: 'MIN([field])' },
  { name: 'IF', description: 'Conditional', example: 'IF([condition], [true], [false])' },
  { name: 'CONCAT', description: 'Concatenate strings', example: 'CONCAT([field1], " ", [field2])' },
  { name: 'ROUND', description: 'Round number', example: 'ROUND([field], 2)' },
  { name: 'YEAR', description: 'Extract year', example: 'YEAR([date_field])' },
  { name: 'MONTH', description: 'Extract month', example: 'MONTH([date_field])' },
];

export function CalculatedFields({ datasetId, availableFields }: CalculatedFieldsProps) {
  const [fields, setFields] = useState<CalculatedField[]>([]);
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [editingField, setEditingField] = useState<CalculatedField | null>(null);
  const [formData, setFormData] = useState({
    name: '',
    description: '',
    expression: '',
    dataType: 'number' as const,
    category: 'custom',
  });

  const saveField = () => {
    if (!formData.name || !formData.expression) {
      toast.error('Name and expression are required');
      return;
    }

    // Simple validation of expression
    const validExpression = validateExpression(formData.expression);
    if (!validExpression.valid) {
      toast.error(`Invalid expression: ${validExpression.error}`);
      return;
    }

    const field: CalculatedField = {
      id: editingField?.id || Date.now().toString(),
      name: formData.name,
      description: formData.description,
      expression: formData.expression,
      dataType: formData.dataType,
      category: formData.category,
      dependencies: extractDependencies(formData.expression),
      createdAt: editingField?.createdAt || new Date(),
      updatedAt: new Date(),
    };

    const updated = editingField
      ? fields.map(f => f.id === editingField.id ? field : f)
      : [...fields, field];

    setFields(updated);
    saveToStorage(datasetId, updated);
    
    toast.success(editingField ? 'Field updated' : 'Field created');
    setIsDialogOpen(false);
    resetForm();
  };

  const deleteField = (id: string) => {
    const updated = fields.filter(f => f.id !== id);
    setFields(updated);
    saveToStorage(datasetId, updated);
    toast.success('Field deleted');
  };

  const resetForm = () => {
    setFormData({
      name: '',
      description: '',
      expression: '',
      dataType: 'number',
      category: 'custom',
    });
    setEditingField(null);
  };

  const openEditDialog = (field: CalculatedField) => {
    setFormData({
      name: field.name,
      description: field.description || '',
      expression: field.expression,
      dataType: field.dataType,
      category: field.category,
    });
    setEditingField(field);
    setIsDialogOpen(true);
  };

  const insertFunction = (functionName: string, example: string) => {
    setFormData(prev => ({
      ...prev,
      expression: prev.expression + (prev.expression ? ' ' : '') + example
    }));
  };

  const insertField = (fieldName: string) => {
    setFormData(prev => ({
      ...prev,
      expression: prev.expression + (prev.expression ? ' ' : '') + `[${fieldName}]`
    }));
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Calculator className="w-5 h-5 text-muted-foreground" />
          <h3 className="font-semibold">Calculated Fields</h3>
          <Badge>{fields.length} fields</Badge>
        </div>
        <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
          <DialogTrigger asChild>
            <Button size="sm" onClick={resetForm}>
              <Plus className="w-4 h-4 mr-2" />
              New Field
            </Button>
          </DialogTrigger>
          <DialogContent className="max-w-3xl">
            <DialogHeader>
              <DialogTitle>{editingField ? 'Edit' : 'Create'} Calculated Field</DialogTitle>
            </DialogHeader>
            <div className="grid grid-cols-2 gap-4">
              {/* Left Column - Form */}
              <div className="space-y-4">
                <div>
                  <Label htmlFor="name">Field Name *</Label>
                  <Input
                    id="name"
                    value={formData.name}
                    onChange={(e) => setFormData(prev => ({ ...prev, name: e.target.value }))}
                    placeholder="e.g., Total Revenue"
                  />
                </div>

                <div>
                  <Label htmlFor="description">Description</Label>
                  <Textarea
                    id="description"
                    value={formData.description}
                    onChange={(e) => setFormData(prev => ({ ...prev, description: e.target.value }))}
                    placeholder="What does this field calculate?"
                    rows={2}
                  />
                </div>

                <div>
                  <Label htmlFor="dataType">Data Type</Label>
                  <Select
                    value={formData.dataType}
                    onValueChange={(value: any) => setFormData(prev => ({ ...prev, dataType: value }))}
                  >
                    <SelectTrigger id="dataType">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="number">Number</SelectItem>
                      <SelectItem value="string">String</SelectItem>
                      <SelectItem value="date">Date</SelectItem>
                      <SelectItem value="boolean">Boolean</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div>
                  <Label htmlFor="expression">Expression *</Label>
                  <Textarea
                    id="expression"
                    value={formData.expression}
                    onChange={(e) => setFormData(prev => ({ ...prev, expression: e.target.value }))}
                    placeholder="e.g., [quantity] * [unit_price]"
                    rows={4}
                    className="font-mono text-sm"
                  />
                </div>

                <div className="flex justify-end gap-2">
                  <Button variant="outline" onClick={() => setIsDialogOpen(false)}>
                    Cancel
                  </Button>
                  <Button onClick={saveField}>
                    {editingField ? 'Update' : 'Create'}
                  </Button>
                </div>
              </div>

              {/* Right Column - Helper */}
              <div className="space-y-4">
                <div>
                  <Label>Available Fields</Label>
                  <ScrollArea className="h-32 border rounded-lg p-2">
                    <div className="space-y-1">
                      {availableFields.map(field => (
                        <Button
                          key={field}
                          size="sm"
                          variant="ghost"
                          className="w-full justify-start text-xs"
                          onClick={() => insertField(field)}
                        >
                          <Plus className="w-3 h-3 mr-1" />
                          {field}
                        </Button>
                      ))}
                    </div>
                  </ScrollArea>
                </div>

                <div>
                  <Label>Common Functions</Label>
                  <ScrollArea className="h-60 border rounded-lg p-2">
                    <div className="space-y-2">
                      {COMMON_FUNCTIONS.map(func => (
                        <div
                          key={func.name}
                          className="p-2 hover:bg-accent rounded cursor-pointer"
                          onClick={() => insertFunction(func.name, func.example)}
                        >
                          <div className="font-mono text-sm font-medium">{func.name}</div>
                          <div className="text-xs text-muted-foreground">{func.description}</div>
                          <code className="text-xs bg-muted px-1 rounded">{func.example}</code>
                        </div>
                      ))}
                    </div>
                  </ScrollArea>
                </div>
              </div>
            </div>
          </DialogContent>
        </Dialog>
      </div>

      <ScrollArea className="h-[600px]">
        <div className="space-y-2">
          {fields.length === 0 ? (
            <Card className="p-8 text-center">
              <Calculator className="w-12 h-12 mx-auto mb-4 opacity-20" />
              <p className="text-muted-foreground">No calculated fields yet</p>
              <p className="text-sm text-muted-foreground mt-1">
                Create custom calculations based on your data
              </p>
            </Card>
          ) : (
            fields.map(field => (
              <Card key={field.id} className="p-4 hover:shadow-md transition-shadow group">
                <div className="flex items-start justify-between">
                  <div className="flex-1">
                    <div className="flex items-center gap-2 mb-2">
                      <Calculator className="w-4 h-4 text-primary" />
                      <h4 className="font-medium">{field.name}</h4>
                      <Badge variant="secondary" className="text-xs">
                        {field.dataType}
                      </Badge>
                    </div>
                    {field.description && (
                      <p className="text-sm text-muted-foreground mb-2">{field.description}</p>
                    )}
                    <code className="text-xs bg-muted px-2 py-1 rounded block mb-2 overflow-x-auto">
                      {field.expression}
                    </code>
                    {field.dependencies.length > 0 && (
                      <div className="flex gap-1 flex-wrap">
                        <span className="text-xs text-muted-foreground">Depends on:</span>
                        {field.dependencies.map(dep => (
                          <Badge key={dep} variant="outline" className="text-xs">
                            {dep}
                          </Badge>
                        ))}
                      </div>
                    )}
                  </div>
                  <div className="flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                    <Button
                      size="icon"
                      variant="ghost"
                      onClick={() => openEditDialog(field)}
                    >
                      <Edit className="w-4 h-4" />
                    </Button>
                    <Button
                      size="icon"
                      variant="ghost"
                      onClick={() => deleteField(field.id)}
                    >
                      <Trash2 className="w-4 h-4 text-destructive" />
                    </Button>
                  </div>
                </div>
              </Card>
            ))
          )}
        </div>
      </ScrollArea>
    </div>
  );
}

// Helper functions
function validateExpression(expr: string): { valid: boolean; error?: string } {
  // Basic validation - check for balanced brackets
  const openBrackets = (expr.match(/\[/g) || []).length;
  const closeBrackets = (expr.match(/\]/g) || []).length;
  
  if (openBrackets !== closeBrackets) {
    return { valid: false, error: 'Unbalanced brackets' };
  }

  return { valid: true };
}

function extractDependencies(expr: string): string[] {
  const matches = expr.match(/\[([^\]]+)\]/g);
  if (!matches) return [];
  
  return matches.map(m => m.slice(1, -1));
}

function saveToStorage(datasetId: string, fields: CalculatedField[]) {
  localStorage.setItem(`exfin_calculated_fields_${datasetId}`, JSON.stringify(fields));
}
