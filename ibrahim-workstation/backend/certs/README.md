# Supabase PostgreSQL CA certificate

`supabase-ca.crt` is a public CA certificate, not a credential. It was downloaded over HTTPS from Supabase's certificate distribution endpoint:

https://supabase-downloads.s3-ap-southeast-1.amazonaws.com/prod/ssl/prod-ca-2021.crt

The certificate is used for `sslmode=verify-full`, which verifies the certificate chain and hostname. The local ignored connection URLs reference this certificate through `sslrootcert`. Deployment environments must use the certificate path appropriate to that environment; do not copy a Windows absolute path into a Linux deployment.

Keep TLS verification enabled. Review certificate validity and official Supabase certificate-rotation guidance before replacing it. See https://supabase.com/docs/guides/platform/ssl-enforcement.
