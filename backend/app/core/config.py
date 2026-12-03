from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env")
    database_url: str = "postgresql+psycopg://postgres:postgres@localhost:5432/grocery"
    secret_key: str = "dev-only-change-me"
    cors_origins: list[str] = ["http://localhost:5173"]
    store_lat: float = 22.3569  # set your real store location
    store_lng: float = 91.7832
    open_hour: int = 9
    close_hour: int = 22
    timezone: str = "Asia/Dhaka"
    stripe_secret_key: str = ""
    currency: str = "usd"  # Stripe has limited BDT support; use SSLCommerz for BDT


settings = Settings()
