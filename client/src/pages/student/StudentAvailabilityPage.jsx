import { useEffect, useState } from 'react';
import {
  getMyStudentAvailability,
  saveMyStudentAvailability,
} from '../../api/studentAvailabilityApi';
import { AvailabilityEditor } from '../../components/schedule/AvailabilityEditor';
import { Alert, Button, Card, CardBody, CardHeader, PageLoader, Spinner } from '../../components/ui';
import { getApiErrorMessage, getApiFieldErrors } from '../../utils/errors';

export function StudentAvailabilityPage() {
  const [form, setForm] = useState({
    preferredDays: [1, 2, 3, 4, 5, 6],
    availabilitySlots: [],
    notes: '',
  });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [banner, setBanner] = useState(null);
  const [fieldErrors, setFieldErrors] = useState({});

  useEffect(() => {
    let active = true;
    getMyStudentAvailability()
      .then((data) => {
        if (!active) return;
        setForm({
          preferredDays: data.preferredDays || [1, 2, 3, 4, 5, 6],
          availabilitySlots: data.availabilitySlots || [],
          notes: data.notes || '',
        });
      })
      .catch((err) => {
        if (active) {
          setBanner({
            tone: 'error',
            text: getApiErrorMessage(err, 'Failed to load your availability.'),
          });
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  async function handleSubmit(event) {
    event.preventDefault();
    setBanner(null);
    setFieldErrors({});
    if (form.preferredDays.length === 0) {
      setFieldErrors({ preferredDays: 'Select at least one preferred day.' });
      return;
    }

    setSaving(true);
    try {
      await saveMyStudentAvailability(form);
      setBanner({
        tone: 'success',
        text: 'Your weekly availability preferences have been saved.',
      });
    } catch (err) {
      setBanner({
        tone: 'error',
        text: getApiErrorMessage(err, 'Unable to save availability.'),
      });
      setFieldErrors(getApiFieldErrors(err));
    } finally {
      setSaving(false);
    }
  }

  if (loading) return <PageLoader message="Loading your availability…" />;

  return (
    <div className="stack-lg">
      <div className="page-header">
        <div>
          <h1>My Availability</h1>
          <p>
            Choose your preferred days and evening slots (3:00 PM – 9:00 PM IST). Admin scheduling
            validates new classes against these preferences.
          </p>
        </div>
      </div>

      {banner && <Alert tone={banner.tone}>{banner.text}</Alert>}

      <Card>
        <CardHeader
          title="Weekly Preferences"
          subtitle="Non-overlapping evening slots only (3:00 PM – 9:00 PM)"
        />
        <CardBody>
          <form onSubmit={handleSubmit} className="stack-md" noValidate>
            <AvailabilityEditor
              preferredDays={form.preferredDays}
              availabilitySlots={form.availabilitySlots}
              notes={form.notes}
              disabled={saving}
              fieldErrors={fieldErrors}
              onChangeDays={(preferredDays) => setForm((f) => ({ ...f, preferredDays }))}
              onChangeSlots={(availabilitySlots) => setForm((f) => ({ ...f, availabilitySlots }))}
              onChangeNotes={(notes) => setForm((f) => ({ ...f, notes }))}
            />

            <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
              <Button type="submit" variant="primary" disabled={saving}>
                {saving ? (
                  <>
                    <Spinner size="sm" light label="Saving" />
                    <span>Saving…</span>
                  </>
                ) : (
                  'Save availability'
                )}
              </Button>
            </div>
          </form>
        </CardBody>
      </Card>
    </div>
  );
}

