from alembic import command


def test_migrations_match_the_models(alembic_config):
    # Raises an error if a model was changed without a migration.
    command.check(alembic_config)
