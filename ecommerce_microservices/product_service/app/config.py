from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    mongodb_url: str = "mongodb://localhost:27017"
    database_name: str = "product_service"

    model_config = SettingsConfigDict(env_file=".env", extra="ignore")


settings = Settings()
